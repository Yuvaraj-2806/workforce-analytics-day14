import express from 'express';
import {
  AttendanceRecord,
  AttendanceEvent,
  BreakSession,
  Employee,
  IdempotencyRecord,
} from '../db.js';
import { authMiddleware } from '../auth.js';
import {
  getCurrentAttendanceStatus,
  processCheckIn,
  processStartBreak,
  processResumeFromBreak,
  processCheckOut,
} from '../attendanceService.js';

const router = express.Router();

// Helper for idempotency handling
async function checkIdempotency(req, res, next) {
  const key = req.headers['x-idempotency-key'] || req.body.idempotencyKey;
  if (!key) return next();

  try {
    const existing = await IdempotencyRecord.findOne({
      companyId: req.authScope.companyId,
      idempotencyKey: key,
    });

    if (existing) {
      return res.status(existing.responseStatus).json(existing.responseBody);
    }

    req.idempotencyKey = key;
    next();
  } catch (err) {
    next();
  }
}

async function saveIdempotency(companyId, userId, key, endpoint, status, body) {
  if (!key) return;
  try {
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours TTL
    await IdempotencyRecord.create({
      companyId,
      userId,
      idempotencyKey: key,
      endpoint,
      responseStatus: status,
      responseBody: body,
      expiresAt,
    });
  } catch (err) {
    // Ignore duplicate key collision
  }
}

// GET /api/v1/attendance/status
router.get('/status', authMiddleware, async (req, res) => {
  try {
    const status = await getCurrentAttendanceStatus(req.user, req.authScope.companyId);
    return res.json({ success: true, data: status });
  } catch (err) {
    return res.status(500).json({ error: 'server_error', message: err.message });
  }
});

// POST /api/v1/attendance/check-in
router.post('/check-in', authMiddleware, checkIdempotency, async (req, res) => {
  try {
    const { latitude, longitude, accuracyMeters, permissionDenied, source } = req.body;
    const session = await processCheckIn({
      user: req.user,
      companyId: req.authScope.companyId,
      latitude: typeof latitude === 'number' ? latitude : null,
      longitude: typeof longitude === 'number' ? longitude : null,
      accuracyMeters: typeof accuracyMeters === 'number' ? accuracyMeters : 10,
      permissionDenied: !!permissionDenied,
      source: source || 'web',
      idempotencyKey: req.idempotencyKey,
    });

    const responseData = { success: true, message: 'Checked in successfully', data: session };
    if (req.idempotencyKey) {
      await saveIdempotency(req.authScope.companyId, req.user._id, req.idempotencyKey, '/check-in', 200, responseData);
    }
    return res.json(responseData);
  } catch (err) {
    const status = err.status || 500;
    return res.status(status).json({ error: err.code || 'check_in_failed', message: err.message, details: err.details });
  }
});

// POST /api/v1/attendance/break
router.post('/break', authMiddleware, checkIdempotency, async (req, res) => {
  try {
    const { reason } = req.body;
    const result = await processStartBreak({
      user: req.user,
      companyId: req.authScope.companyId,
      reason: reason || 'Lunch / Rest break',
      idempotencyKey: req.idempotencyKey,
    });

    const responseData = { success: true, message: 'Break started', data: result };
    if (req.idempotencyKey) {
      await saveIdempotency(req.authScope.companyId, req.user._id, req.idempotencyKey, '/break', 200, responseData);
    }
    return res.json(responseData);
  } catch (err) {
    const status = err.status || 500;
    return res.status(status).json({ error: 'break_failed', message: err.message });
  }
});

// POST /api/v1/attendance/resume
router.post('/resume', authMiddleware, checkIdempotency, async (req, res) => {
  try {
    const session = await processResumeFromBreak({
      user: req.user,
      companyId: req.authScope.companyId,
      idempotencyKey: req.idempotencyKey,
    });

    const responseData = { success: true, message: 'Resumed from break', data: session };
    if (req.idempotencyKey) {
      await saveIdempotency(req.authScope.companyId, req.user._id, req.idempotencyKey, '/resume', 200, responseData);
    }
    return res.json(responseData);
  } catch (err) {
    const status = err.status || 500;
    return res.status(status).json({ error: 'resume_failed', message: err.message });
  }
});

// POST /api/v1/attendance/check-out
router.post('/check-out', authMiddleware, checkIdempotency, async (req, res) => {
  try {
    const { source } = req.body;
    const session = await processCheckOut({
      user: req.user,
      companyId: req.authScope.companyId,
      source: source || 'web',
      idempotencyKey: req.idempotencyKey,
    });

    const responseData = { success: true, message: 'Checked out successfully', data: session };
    if (req.idempotencyKey) {
      await saveIdempotency(req.authScope.companyId, req.user._id, req.idempotencyKey, '/check-out', 200, responseData);
    }
    return res.json(responseData);
  } catch (err) {
    const status = err.status || 500;
    return res.status(status).json({ error: 'check_out_failed', message: err.message });
  }
});

// GET /api/v1/attendance/history
router.get('/history', authMiddleware, async (req, res) => {
  try {
    const { role, companyId, departmentId, teamId, userId, employeeId } = req.authScope;

    const filter = { companyId };

    if (role === 'Employee') {
      filter.userId = userId;
    } else if (role === 'TeamLead' && teamId) {
      // Find employee IDs in team
      const teamEmpIds = (await Employee.find({ teamId }).select('_id')).map(e => e._id);
      filter.employeeId = { $in: teamEmpIds };
    } else if (role === 'Manager' && departmentId) {
      // Find employee IDs in department
      const deptEmpIds = (await Employee.find({ departmentId }).select('_id')).map(e => e._id);
      filter.employeeId = { $in: deptEmpIds };
    }

    if (req.query.workDate) {
      filter.workDate = req.query.workDate;
    }
    if (req.query.startDate && req.query.endDate) {
      filter.workDate = { $gte: req.query.startDate, $lte: req.query.endDate };
    }
    if (req.query.status) {
      filter.status = req.query.status;
    }

    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const skip = (page - 1) * limit;

    const [records, total] = await Promise.all([
      AttendanceRecord.find(filter)
        .populate('employeeId', 'fullName email employeeCode roleName departmentId locationId')
        .populate('shiftId', 'name type')
        .sort({ workDate: -1, checkInTime: -1 })
        .skip(skip)
        .limit(limit),
      AttendanceRecord.countDocuments(filter),
    ]);

    return res.json({
      success: true,
      data: records,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (err) {
    return res.status(500).json({ error: 'server_error', message: err.message });
  }
});

// GET /api/v1/attendance/live (Live status snapshot for today)
router.get('/live', authMiddleware, async (req, res) => {
  try {
    const { role, companyId, departmentId, teamId, userId } = req.authScope;
    const todayStr = new Date().toISOString().split('T')[0];

    const filter = { companyId, workDate: todayStr };

    if (role === 'Employee') {
      filter.userId = userId;
    } else if (role === 'TeamLead' && teamId) {
      const teamEmpIds = (await Employee.find({ teamId }).select('_id')).map(e => e._id);
      filter.employeeId = { $in: teamEmpIds };
    } else if (role === 'Manager' && departmentId) {
      const deptEmpIds = (await Employee.find({ departmentId }).select('_id')).map(e => e._id);
      filter.employeeId = { $in: deptEmpIds };
    }

    const liveSessions = await AttendanceRecord.find(filter)
      .populate('employeeId', 'fullName email employeeCode roleName departmentId locationId avatarUrl')
      .populate('shiftId', 'name startTime endTime')
      .sort({ checkInTime: -1 });

    return res.json({ success: true, data: liveSessions });
  } catch (err) {
    return res.status(500).json({ error: 'server_error', message: err.message });
  }
});

export default router;
