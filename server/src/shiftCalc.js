export function parseTimeToMinutes(hhmm) {
  if (!hhmm || typeof hhmm !== 'string') return 0;
  const [h, m] = hhmm.split(':').map((v) => parseInt(v, 10));
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

export function formatMinutesToHhmm(totalMinutes) {
  const safe = Math.max(0, Math.round(totalMinutes));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function computeShiftScheduledDurationHours(startTimeHhmm, endTimeHhmm) {
  const startMin = parseTimeToMinutes(startTimeHhmm);
  const endMin = parseTimeToMinutes(endTimeHhmm);
  let durationMinutes = endMin - startMin;
  if (durationMinutes < 0) {
    durationMinutes += 24 * 60;
  }
  return durationMinutes / 60;
}

export function calculateLateness({ checkInDate, scheduledStartTimeHhmm, graceMinutes = 15 }) {
  if (!scheduledStartTimeHhmm) {
    return { isLate: false, lateMinutes: 0 };
  }

  const checkIn = new Date(checkInDate);
  const checkInMinutes = checkIn.getUTCHours() * 60 + checkIn.getUTCMinutes();
  const scheduledStartMinutes = parseTimeToMinutes(scheduledStartTimeHhmm);

  const diff = checkInMinutes - scheduledStartMinutes;
  if (diff > graceMinutes) {
    return { isLate: true, lateMinutes: diff };
  }
  return { isLate: false, lateMinutes: 0 };
}

export function computeLateness(checkInDate, shift) {
  if (!shift || shift.type === 'flexible') {
    return { isLate: false, lateMinutes: 0 };
  }
  const startTime = shift.startTime || shift.start_time || '09:00';
  const grace = shift.gracePeriodMinutes ?? shift.grace_minutes ?? 15;

  const checkIn = new Date(checkInDate);
  const checkInMinutes = checkIn.getUTCHours() * 60 + checkIn.getUTCMinutes();
  const scheduledStartMinutes = parseTimeToMinutes(startTime);

  let diff = checkInMinutes - scheduledStartMinutes;
  if (diff < -12 * 60) diff += 24 * 60; // Cross-midnight adjustment
  if (diff > 12 * 60) diff -= 24 * 60;

  if (diff > grace) {
    return { isLate: true, lateMinutes: diff - grace };
  }
  return { isLate: false, lateMinutes: 0 };
}

export function computeEarlyDeparture(checkOutDate, checkInDate, shift) {
  if (!shift || shift.type === 'flexible') {
    return { isEarly: false, earlyMinutes: 0 };
  }
  const endTime = shift.endTime || shift.end_time || '18:00';
  const checkOut = new Date(checkOutDate);
  const checkOutMinutes = checkOut.getUTCHours() * 60 + checkOut.getUTCMinutes();
  const scheduledEndMinutes = parseTimeToMinutes(endTime);

  let diff = scheduledEndMinutes - checkOutMinutes;
  if (diff < -12 * 60) diff += 24 * 60;
  if (diff > 0 && diff < 12 * 60) {
    return { isEarly: true, earlyMinutes: diff };
  }
  return { isEarly: false, earlyMinutes: 0 };
}

export function calculateEarlyDeparture({ checkOutDate, scheduledEndTimeHhmm }) {
  return computeEarlyDeparture(checkOutDate, null, { endTime: scheduledEndTimeHhmm });
}

export function computeWorkingSeconds(checkInDate, checkOutDate, totalBreakSeconds = 0) {
  const start = new Date(checkInDate).getTime();
  const end = new Date(checkOutDate).getTime();
  const grossSeconds = Math.max(0, Math.round((end - start) / 1000));
  return Math.max(0, grossSeconds - totalBreakSeconds);
}

export function computeOvertimeSeconds(workingSeconds, shift) {
  const thresholdHours = shift?.overtimeThresholdHours || shift?.overtime_after_hours || 9;
  const thresholdSeconds = thresholdHours * 3600;
  return Math.max(0, workingSeconds - thresholdSeconds);
}

export function detectSuspiciousDurations({ workingSeconds, totalBreakSeconds }) {
  const flags = [];
  if (workingSeconds > 16 * 3600) {
    flags.push('impossible_working_hours');
  }
  if (totalBreakSeconds > 8 * 3600) {
    flags.push('excessive_break_duration');
  }
  return flags;
}

export function resolveWorkDate(timestamp, shiftType = 'regular') {
  const d = new Date(timestamp);
  return d.toISOString().split('T')[0];
}

export function calculateSessionTotals({
  checkInDate,
  checkOutDate,
  totalBreakMinutes = 0,
  overtimeThresholdHours = 9,
}) {
  const checkIn = new Date(checkInDate).getTime();
  const checkOut = new Date(checkOutDate).getTime();

  if (checkOut < checkIn) {
    throw new Error('Check-out timestamp cannot precede check-in timestamp.');
  }

  const grossElapsedMinutes = Math.max(0, Math.round((checkOut - checkIn) / (1000 * 60)));
  const netWorkingMinutes = Math.max(0, grossElapsedMinutes - totalBreakMinutes);

  const overtimeThresholdMinutes = overtimeThresholdHours * 60;
  const overtimeMinutes = Math.max(0, netWorkingMinutes - overtimeThresholdMinutes);

  const suspiciousFlags = [];
  if (grossElapsedMinutes > 16 * 60) {
    suspiciousFlags.push('excessive_session_duration_gt_16h');
  }
  if (totalBreakMinutes > 8 * 60) {
    suspiciousFlags.push('excessive_break_duration_gt_8h');
  }

  return {
    grossElapsedMinutes,
    netWorkingMinutes,
    overtimeMinutes,
    suspiciousFlags,
  };
}
