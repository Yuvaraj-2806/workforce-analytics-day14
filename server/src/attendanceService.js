import {
  AttendanceRecord,
  AttendanceEvent,
  BreakSession,
  ShiftAssignment,
  Shift,
  Location,
  Notification,
  IdempotencyRecord,
  Employee,
} from './db.js';
import { evaluateGeofence } from './geofence.js';
import { calculateLateness, calculateEarlyDeparture, calculateSessionTotals } from './shiftCalc.js';
import { logAudit } from './audit.js';
import { broadcastAttendanceUpdate, pushNotification } from './ws.js';

function getTodayWorkDate(date = new Date()) {
  return date.toISOString().split('T')[0];
}

export async function getCurrentAttendanceStatus(user, companyId) {
  const workDate = getTodayWorkDate();
  const session = await AttendanceRecord.findOne({
    companyId,
    userId: user._id,
    workDate,
  }).populate('shiftId');

  const shiftAssignment = await ShiftAssignment.findOne({
    companyId,
    userId: user._id,
  }).populate('shiftId');

  const shift = shiftAssignment?.shiftId || null;
  const attendancePolicy = shiftAssignment?.attendancePolicy || 'office';

  let activeBreak = null;
  if (session && session.status === 'on_break') {
    activeBreak = await BreakSession.findOne({
      companyId,
      attendanceRecordId: session._id,
      endTime: null,
    }).sort({ startTime: -1 });
  }

  return {
    workDate,
    session: session ? {
      id: String(session._id),
      status: session.status,
      checkInTime: session.checkInTime,
      checkOutTime: session.checkOutTime,
      totalBreakMinutes: session.totalBreakMinutes,
      workingMinutes: session.workingMinutes,
      overtimeMinutes: session.overtimeMinutes,
      isLate: session.isLate,
      lateMinutes: session.lateMinutes,
      isEarlyDeparture: session.isEarlyDeparture,
      earlyDepartureMinutes: session.earlyDepartureMinutes,
      attendancePolicy: session.attendancePolicy,
      checkInInGeofence: session.checkInInGeofence,
    } : null,
    activeBreak: activeBreak ? {
      id: String(activeBreak._id),
      startTime: activeBreak.startTime,
      reason: activeBreak.reason,
    } : null,
    shift: shift ? {
      id: String(shift._id),
      name: shift.name,
      type: shift.type,
      startTime: shift.startTime,
      endTime: shift.endTime,
      fullDayHours: shift.fullDayHours,
    } : null,
    attendancePolicy,
  };
}

export async function processCheckIn({
  user,
  companyId,
  latitude = null,
  longitude = null,
  accuracyMeters = 10,
  permissionDenied = false,
  source = 'web',
  idempotencyKey = null,
}) {
  const now = new Date();
  const workDate = getTodayWorkDate(now);

  // 1. Check if session already exists for today
  const existingSession = await AttendanceRecord.findOne({ companyId, userId: user._id, workDate });
  if (existingSession) {
    if (['checked_in', 'working', 'on_break'].includes(existingSession.status)) {
      const error = new Error('You are already checked in for today.');
      error.status = 409;
      error.code = 'ALREADY_CHECKED_IN';
      throw error;
    }
    if (existingSession.status === 'checked_out') {
      const error = new Error('You have already completed your shift and checked out today.');
      error.status = 409;
      error.code = 'ALREADY_CHECKED_OUT';
      throw error;
    }
  }

  // 2. Fetch user's shift assignment & company locations for geofencing
  const shiftAssignment = await ShiftAssignment.findOne({ companyId, userId: user._id }).populate('shiftId');
  const shift = shiftAssignment?.shiftId || null;
  const attendancePolicy = shiftAssignment?.attendancePolicy || 'office';

  const locations = await Location.find({ companyId, status: 'active' });

  // 3. Evaluate Geofence
  const geoResult = evaluateGeofence({
    latitude,
    longitude,
    accuracyMeters,
    permissionDenied,
    attendancePolicy,
    geofences: locations,
  });

  if (!geoResult.allowed) {
    const error = new Error(geoResult.message || 'You must be within an authorized office geofence to check in.');
    error.status = 400;
    error.code = 'GEOFENCE_VIOLATION';
    error.details = geoResult;
    throw error;
  }

  // 4. Calculate Lateness
  const scheduledStartTime = shift?.startTime || '09:00';
  const scheduledEndTime = shift?.endTime || '18:00';
  const lateness = calculateLateness({
    checkInDate: now,
    scheduledStartTimeHhmm: scheduledStartTime,
    graceMinutes: shift?.gracePeriodMinutes || 15,
  });

  // 5. Create AttendanceRecord atomically with duplicate key race condition protection
  let session;
  try {
    session = await AttendanceRecord.create({
      companyId,
      userId: user._id,
      employeeId: user.employeeId,
      workDate,
      shiftId: shift?._id || null,
      status: 'working',
      checkInTime: now,
      scheduledStartTime,
      scheduledEndTime,
      totalBreakMinutes: 0,
      workingMinutes: 0,
      overtimeMinutes: 0,
      isLate: lateness.isLate,
      lateMinutes: lateness.lateMinutes,
      attendancePolicy,
      source,
      checkInAccuracyMeters: accuracyMeters,
      checkInInGeofence: geoResult.inGeofence,
      locationPermissionDenied: permissionDenied,
      idempotencyKey: idempotencyKey || undefined,
    });
  } catch (err) {
    if (err.code === 11000 || err.name === 'MongoServerError') {
      const duplicateRecord = await AttendanceRecord.findOne({ companyId, userId: user._id, workDate });
      const error = new Error('Concurrent check-in conflict: You are already checked in for today.');
      error.status = 409;
      error.code = 'ALREADY_CHECKED_IN';
      error.session = duplicateRecord;
      throw error;
    }
    throw err;
  }

  // 6. Record AttendanceEvent (check_in)
  await AttendanceEvent.create({
    companyId,
    attendanceRecordId: session._id,
    userId: user._id,
    eventType: 'check_in',
    timestamp: now,
    latitude,
    longitude,
    accuracyMeters,
    inGeofence: geoResult.inGeofence,
    locationPermissionDenied: permissionDenied,
    source,
    idempotencyKey: idempotencyKey ? `${idempotencyKey}_event` : undefined,
  });

  // 7. Push notification if late
  if (lateness.isLate) {
    const notif = await Notification.create({
      companyId,
      userId: user._id,
      type: 'late_arrival',
      title: 'Late Arrival Recorded',
      message: `You checked in at ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}, which is ${lateness.lateMinutes} minutes past your scheduled start time.`,
    });
    pushNotification(user._id, notif);
  }

  // 8. Audit Log & WS Broadcast
  await logAudit({
    companyId,
    actorId: user._id,
    actorName: user.name,
    actorRole: user.role,
    action: 'Employee Check-In',
    targetType: 'AttendanceRecord',
    targetId: session._id,
    status: 'Success',
    details: { workDate, isLate: lateness.isLate, inGeofence: geoResult.inGeofence, attendancePolicy },
  });

  broadcastAttendanceUpdate({
    companyId,
    userId: user._id,
    departmentId: user.departmentId,
    teamId: user.teamId,
    userName: user.name,
    eventType: 'check_in',
    status: 'working',
    workDate,
  });

  return session;
}

export async function processStartBreak({
  user,
  companyId,
  reason = 'General break',
  idempotencyKey = null,
}) {
  const now = new Date();
  const workDate = getTodayWorkDate(now);

  // Atomic state transition: only working sessions can transition to on_break
  const session = await AttendanceRecord.findOneAndUpdate(
    { companyId, userId: user._id, workDate, status: 'working' },
    { $set: { status: 'on_break' } },
    { new: true }
  );

  if (!session) {
    const current = await AttendanceRecord.findOne({ companyId, userId: user._id, workDate });
    if (!current) {
      const error = new Error('No active attendance session found for today. Please check in first.');
      error.status = 400;
      error.code = 'NOT_CHECKED_IN';
      throw error;
    }
    if (current.status === 'on_break') {
      const error = new Error('You are already on a break.');
      error.status = 409;
      error.code = 'ALREADY_ON_BREAK';
      throw error;
    }
    if (current.status === 'checked_out') {
      const error = new Error('Cannot start break because your shift has already ended.');
      error.status = 400;
      error.code = 'ALREADY_CHECKED_OUT';
      throw error;
    }
    const error = new Error(`Cannot start break while in '${current.status}' status.`);
    error.status = 400;
    error.code = 'INVALID_STATUS';
    throw error;
  }

  // Record BreakSession
  const breakSession = await BreakSession.create({
    companyId,
    attendanceRecordId: session._id,
    userId: user._id,
    startTime: now,
    endTime: null,
    durationMinutes: 0,
    reason,
  });

  // Record AttendanceEvent (break_start)
  await AttendanceEvent.create({
    companyId,
    attendanceRecordId: session._id,
    userId: user._id,
    eventType: 'break_start',
    timestamp: now,
    idempotencyKey: idempotencyKey ? `${idempotencyKey}_event` : undefined,
  });

  broadcastAttendanceUpdate({
    companyId,
    userId: user._id,
    departmentId: user.departmentId,
    teamId: user.teamId,
    userName: user.name,
    eventType: 'break_start',
    status: 'on_break',
    workDate,
  });

  return { session, breakSession };
}

export async function processResumeWork({
  user,
  companyId,
  idempotencyKey = null,
}) {
  const now = new Date();
  const workDate = getTodayWorkDate(now);

  // Atomic state transition: only on_break sessions can transition back to working
  const session = await AttendanceRecord.findOneAndUpdate(
    { companyId, userId: user._id, workDate, status: 'on_break' },
    { $set: { status: 'working' } },
    { new: true }
  );

  if (!session) {
    const current = await AttendanceRecord.findOne({ companyId, userId: user._id, workDate });
    if (!current) {
      const error = new Error('No attendance record found for today. Please check in first.');
      error.status = 400;
      error.code = 'NOT_CHECKED_IN';
      throw error;
    }
    if (current.status === 'working') {
      const error = new Error('You are already actively working.');
      error.status = 409;
      error.code = 'ALREADY_WORKING';
      throw error;
    }
    const error = new Error(`Cannot resume work while in '${current.status}' status.`);
    error.status = 400;
    error.code = 'INVALID_STATUS';
    throw error;
  }

  // Close active BreakSession
  const activeBreak = await BreakSession.findOne({
    companyId,
    attendanceRecordId: session._id,
    endTime: null,
  }).sort({ startTime: -1 });

  if (activeBreak) {
    activeBreak.endTime = now;
    const duration = Math.max(0, Math.round((now.getTime() - new Date(activeBreak.startTime).getTime()) / (1000 * 60)));
    activeBreak.durationMinutes = duration;
    await activeBreak.save();

    // Recompute total break minutes on session
    const allBreaks = await BreakSession.find({ companyId, attendanceRecordId: session._id });
    const totalBreaks = allBreaks.reduce((acc, b) => acc + (b.durationMinutes || 0), 0);
    session.totalBreakMinutes = totalBreaks;
    await session.save();
  }

  // Record AttendanceEvent (break_end)
  await AttendanceEvent.create({
    companyId,
    attendanceRecordId: session._id,
    userId: user._id,
    eventType: 'break_end',
    timestamp: now,
    idempotencyKey: idempotencyKey ? `${idempotencyKey}_event` : undefined,
  });

  broadcastAttendanceUpdate({
    companyId,
    userId: user._id,
    departmentId: user.departmentId,
    teamId: user.teamId,
    userName: user.name,
    eventType: 'break_end',
    status: 'working',
    workDate,
  });

  return session;
}

export async function processCheckOut({
  user,
  companyId,
  latitude = null,
  longitude = null,
  accuracyMeters = 10,
  permissionDenied = false,
  source = 'web',
  idempotencyKey = null,
}) {
  const now = new Date();
  const workDate = getTodayWorkDate(now);

  const session = await AttendanceRecord.findOne({ companyId, userId: user._id, workDate });
  if (!session) {
    const error = new Error('No active attendance record found for today. Please check in first.');
    error.status = 400;
    error.code = 'NOT_CHECKED_IN';
    throw error;
  }

  if (session.status === 'checked_out') {
    const error = new Error('You have already completed your shift and checked out today.');
    error.status = 409;
    error.code = 'ALREADY_CHECKED_OUT';
    throw error;
  }

  // 1. Auto-close any open break session
  const activeBreak = await BreakSession.findOne({
    companyId,
    attendanceRecordId: session._id,
    endTime: null,
  });
  if (activeBreak) {
    activeBreak.endTime = now;
    activeBreak.durationMinutes = Math.max(0, Math.round((now.getTime() - new Date(activeBreak.startTime).getTime()) / (1000 * 60)));
    await activeBreak.save();
  }

  // 2. Fetch all completed breaks
  const allBreaks = await BreakSession.find({ companyId, attendanceRecordId: session._id });
  const totalBreakMinutes = allBreaks.reduce((acc, b) => acc + (b.durationMinutes || 0), 0);

  // 3. Shift calculations
  const shiftAssignment = await ShiftAssignment.findOne({ companyId, userId: user._id }).populate('shiftId');
  const shift = shiftAssignment?.shiftId || null;

  const totals = calculateSessionTotals({
    checkInDate: session.checkInTime,
    checkOutDate: now,
    totalBreakMinutes,
    overtimeThresholdHours: shift?.overtimeThresholdHours || 9,
  });

  const earlyDeparture = calculateEarlyDeparture({
    checkOutDate: now,
    scheduledEndTimeHhmm: session.scheduledEndTime || '18:00',
  });

  // 4. Update session
  session.status = 'checked_out';
  session.checkOutTime = now;
  session.totalBreakMinutes = totalBreakMinutes;
  session.workingMinutes = totals.netWorkingMinutes;
  session.overtimeMinutes = totals.overtimeMinutes;
  session.isEarlyDeparture = earlyDeparture.isEarly;
  session.earlyDepartureMinutes = earlyDeparture.earlyMinutes;
  session.suspiciousFlags = totals.suspiciousFlags;
  session.checkOutAccuracyMeters = accuracyMeters;
  await session.save();

  // 5. Record AttendanceEvent (check_out)
  await AttendanceEvent.create({
    companyId,
    attendanceRecordId: session._id,
    userId: user._id,
    eventType: 'check_out',
    timestamp: now,
    latitude,
    longitude,
    accuracyMeters,
    locationPermissionDenied: permissionDenied,
    source,
    idempotencyKey: idempotencyKey ? `${idempotencyKey}_event` : undefined,
  });

  // 6. Push notification if early departure
  if (earlyDeparture.isEarly && earlyDeparture.earlyMinutes > 15) {
    const notif = await Notification.create({
      companyId,
      userId: user._id,
      type: 'early_departure',
      title: 'Early Departure Recorded',
      message: `You checked out at ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}, which is ${earlyDeparture.earlyMinutes} minutes before your scheduled end time.`,
    });
    pushNotification(user._id, notif);
  }

  // 7. Audit Log & WS Broadcast
  await logAudit({
    companyId,
    actorId: user._id,
    actorName: user.name,
    actorRole: user.role,
    action: 'Employee Check-Out',
    targetType: 'AttendanceRecord',
    targetId: session._id,
    status: 'Success',
    details: {
      workDate,
      workingMinutes: totals.netWorkingMinutes,
      overtimeMinutes: totals.overtimeMinutes,
      isEarly: earlyDeparture.isEarly,
    },
  });

  broadcastAttendanceUpdate({
    companyId,
    userId: user._id,
    departmentId: user.departmentId,
    teamId: user.teamId,
    userName: user.name,
    eventType: 'check_out',
    status: 'checked_out',
    workDate,
  });

  return session;
}

export { processResumeWork as processResumeFromBreak };
