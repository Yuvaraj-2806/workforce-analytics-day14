import express from 'express';
import {
  CorrectionRequest,
  AttendanceRecord,
  ApprovalHistory,
  Notification,
  Employee,
  isValidObjectId,
} from '../db.js';
import { authMiddleware, requireRoles } from '../auth.js';
import { logAudit } from '../audit.js';
import { pushNotification } from '../ws.js';

const router = express.Router();

// POST /api/v1/attendance/corrections (Submit correction)
router.post('/', authMiddleware, async (req, res) => {
  try {
    const { workDate, requestedCheckIn, requestedCheckOut, reason, attendanceRecordId } = req.body;

    if (!workDate || !requestedCheckIn || !requestedCheckOut || !reason) {
      return res.status(400).json({ error: 'bad_request', message: 'All correction fields and reason are required.' });
    }

    const { companyId, userId, employeeId } = req.authScope;

    let originalCheckIn = null;
    let originalCheckOut = null;

    if (attendanceRecordId && isValidObjectId(attendanceRecordId)) {
      const existingRecord = await AttendanceRecord.findById(attendanceRecordId);
      if (existingRecord) {
        originalCheckIn = existingRecord.checkInTime;
        originalCheckOut = existingRecord.checkOutTime;
      }
    }

    const checkInDate = String(requestedCheckIn).includes('T')
      ? new Date(requestedCheckIn)
      : new Date(`${workDate}T${requestedCheckIn}:00.000Z`);
    const checkOutDate = String(requestedCheckOut).includes('T')
      ? new Date(requestedCheckOut)
      : new Date(`${workDate}T${requestedCheckOut}:00.000Z`);

    const correction = await CorrectionRequest.create({
      companyId,
      attendanceRecordId: attendanceRecordId && isValidObjectId(attendanceRecordId) ? attendanceRecordId : null,
      userId,
      employeeId,
      workDate,
      originalCheckIn,
      originalCheckOut,
      requestedCheckIn: checkInDate,
      requestedCheckOut: checkOutDate,
      reason: reason.trim(),
      status: 'pending',
    });

    await logAudit({
      companyId,
      actorId: userId,
      actorName: req.user.name,
      actorRole: req.user.role,
      action: 'Attendance Correction Submitted',
      targetType: 'CorrectionRequest',
      targetId: correction._id,
      status: 'Success',
      details: { workDate, reason },
    });

    return res.status(201).json({
      success: true,
      message: 'Correction request submitted for approval.',
      data: correction,
    });
  } catch (err) {
    return res.status(500).json({ error: 'server_error', message: err.message });
  }
});

// GET /api/v1/attendance/corrections (List corrections scoped by RBAC)
router.get('/', authMiddleware, async (req, res) => {
  try {
    const { role, companyId, departmentId, teamId, userId } = req.authScope;

    const filter = { companyId };

    if (role === 'Employee') {
      filter.userId = userId;
    } else if (role === 'TeamLead' && teamId) {
      const teamEmpIds = (await Employee.find({ teamId }).select('_id')).map((e) => e._id);
      filter.employeeId = { $in: teamEmpIds };
    } else if (role === 'Manager' && departmentId) {
      const deptEmpIds = (await Employee.find({ departmentId }).select('_id')).map((e) => e._id);
      filter.employeeId = { $in: deptEmpIds };
    }

    if (req.query.status) {
      filter.status = req.query.status;
    }

    const corrections = await CorrectionRequest.find(filter)
      .populate('employeeId', 'fullName email employeeCode departmentId')
      .populate('reviewedBy', 'name email role')
      .sort({ createdAt: -1 });

    return res.json({ success: true, data: corrections });
  } catch (err) {
    return res.status(500).json({ error: 'server_error', message: err.message });
  }
});

// PATCH /api/v1/attendance/corrections/:id/approve
router.patch('/:id/approve', authMiddleware, requireRoles('Admin', 'HR', 'Manager', 'TeamLead'), async (req, res) => {
  try {
    const { id } = req.params;
    const { comment } = req.body;

    if (!isValidObjectId(id)) {
      return res.status(400).json({ error: 'invalid_id', message: 'Invalid correction request ID' });
    }

    const { companyId, role, departmentId } = req.authScope;

    const correction = await CorrectionRequest.findOne({ _id: id, companyId }).populate('employeeId');
    if (!correction) {
      return res.status(404).json({ error: 'not_found', message: 'Correction request not found' });
    }

    if (correction.status !== 'pending') {
      return res.status(400).json({ error: 'invalid_state', message: `Request is already ${correction.status}` });
    }

    // Manager can only approve requests from their own department
    const empDeptId = String(correction.employeeId?.departmentId?._id || correction.employeeId?.departmentId || '');
    if (role === 'Manager' && empDeptId && String(departmentId) !== empDeptId) {
      return res.status(403).json({ error: 'forbidden', message: 'Cannot approve corrections for employees outside your department.' });
    }

    correction.status = 'approved';
    correction.reviewedBy = req.user._id;
    correction.reviewerComment = comment || 'Approved';
    correction.reviewedAt = new Date();
    await correction.save();

    // Update AttendanceRecord with corrected values
    let record = null;
    if (correction.attendanceRecordId) {
      record = await AttendanceRecord.findById(correction.attendanceRecordId);
    } else {
      record = await AttendanceRecord.findOne({ companyId, userId: correction.userId, workDate: correction.workDate });
    }

    if (record) {
      record.checkInTime = correction.requestedCheckIn;
      record.checkOutTime = correction.requestedCheckOut;
      record.status = 'checked_out';
      const gross = Math.max(0, Math.round((new Date(correction.requestedCheckOut) - new Date(correction.requestedCheckIn)) / (1000 * 60)));
      record.workingMinutes = Math.max(0, gross - (record.totalBreakMinutes || 0));
      await record.save();
    }

    // Record approval history
    await ApprovalHistory.create({
      companyId,
      requestId: correction._id,
      requestType: 'correction',
      actorId: req.user._id,
      actorRole: req.user.role,
      action: 'approve',
      comment: comment || 'Approved',
      timestamp: new Date(),
    });

    // Notify employee
    const notif = await Notification.create({
      companyId,
      userId: correction.userId,
      type: 'correction_decision',
      title: 'Correction Request Approved',
      message: `Your attendance correction for ${correction.workDate} was approved by ${req.user.name}.`,
    });
    pushNotification(correction.userId, notif);

    await logAudit({
      companyId,
      actorId: req.user._id,
      actorName: req.user.name,
      actorRole: req.user.role,
      action: 'Attendance Correction Approved',
      targetType: 'CorrectionRequest',
      targetId: correction._id,
      status: 'Success',
      details: { workDate: correction.workDate, comment },
    });

    return res.json({ success: true, message: 'Correction approved and attendance record updated.', data: correction });
  } catch (err) {
    return res.status(500).json({ error: 'server_error', message: err.message });
  }
});

// PATCH /api/v1/attendance/corrections/:id/reject
router.patch('/:id/reject', authMiddleware, requireRoles('Admin', 'HR', 'Manager', 'TeamLead'), async (req, res) => {
  try {
    const { id } = req.params;
    const { comment } = req.body;

    if (!isValidObjectId(id)) {
      return res.status(400).json({ error: 'invalid_id', message: 'Invalid correction request ID' });
    }

    const { companyId, role, departmentId } = req.authScope;

    const correction = await CorrectionRequest.findOne({ _id: id, companyId }).populate('employeeId');
    if (!correction) {
      return res.status(404).json({ error: 'not_found', message: 'Correction request not found' });
    }

    if (correction.status !== 'pending') {
      return res.status(400).json({ error: 'invalid_state', message: `Request is already ${correction.status}` });
    }

    const empDeptId = String(correction.employeeId?.departmentId?._id || correction.employeeId?.departmentId || '');
    if (role === 'Manager' && empDeptId && String(departmentId) !== empDeptId) {
      return res.status(403).json({ error: 'forbidden', message: 'Cannot reject corrections for employees outside your department.' });
    }

    correction.status = 'rejected';
    correction.reviewedBy = req.user._id;
    correction.reviewerComment = comment || 'Rejected';
    correction.reviewedAt = new Date();
    await correction.save();

    await ApprovalHistory.create({
      companyId,
      requestId: correction._id,
      requestType: 'correction',
      actorId: req.user._id,
      actorRole: req.user.role,
      action: 'reject',
      comment: comment || 'Rejected',
      timestamp: new Date(),
    });

    const notif = await Notification.create({
      companyId,
      userId: correction.userId,
      type: 'correction_decision',
      title: 'Correction Request Rejected',
      message: `Your attendance correction for ${correction.workDate} was rejected. Note: ${comment || 'No reason provided.'}`,
    });
    pushNotification(correction.userId, notif);

    await logAudit({
      companyId,
      actorId: req.user._id,
      actorName: req.user.name,
      actorRole: req.user.role,
      action: 'Attendance Correction Rejected',
      targetType: 'CorrectionRequest',
      targetId: correction._id,
      status: 'Warning',
      details: { workDate: correction.workDate, comment },
    });

    return res.json({ success: true, message: 'Correction request rejected.', data: correction });
  } catch (err) {
    return res.status(500).json({ error: 'server_error', message: err.message });
  }
});

export default router;
