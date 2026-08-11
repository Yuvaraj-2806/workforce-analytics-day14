import express from 'express';
import { AuditLog } from '../db.js';
import { authMiddleware, requireRoles } from '../auth.js';

const router = express.Router();

// GET /api/v1/audit-logs (Admin & HR only)
router.get('/', authMiddleware, requireRoles('Admin', 'HR'), async (req, res) => {
  try {
    const { companyId } = req.authScope;

    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 25));
    const skip = (page - 1) * limit;

    const filter = { companyId };
    if (req.query.status) {
      filter.status = req.query.status;
    }
    if (req.query.search) {
      const s = req.query.search.trim();
      filter.$or = [
        { action: { $regex: s, $options: 'i' } },
        { actorName: { $regex: s, $options: 'i' } },
        { targetType: { $regex: s, $options: 'i' } },
      ];
    }

    const [logs, total] = await Promise.all([
      AuditLog.find(filter).sort({ timestamp: -1 }).skip(skip).limit(limit),
      AuditLog.countDocuments(filter),
    ]);

    return res.json({
      success: true,
      data: logs,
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

export default router;
