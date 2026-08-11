import express from 'express';
import { Location, Department, Team, Employee } from '../db.js';
import { authMiddleware } from '../auth.js';

const router = express.Router();

// GET /api/v1/locations
router.get('/locations', authMiddleware, async (req, res) => {
  try {
    const locations = await Location.find({
      companyId: req.authScope.companyId,
      status: 'active',
    }).sort({ name: 1 });

    return res.json({ success: true, data: locations });
  } catch (err) {
    return res.status(500).json({ error: 'server_error', message: err.message });
  }
});

// GET /api/v1/departments
router.get('/departments', authMiddleware, async (req, res) => {
  try {
    const departments = await Department.find({
      companyId: req.authScope.companyId,
      status: 'active',
    }).populate('managerId', 'fullName email employeeCode avatarUrl');

    // Aggregate real employee counts per department
    const headcounts = await Employee.aggregate([
      { $match: { companyId: req.authScope.companyId, employmentStatus: 'active' } },
      { $group: { _id: '$departmentId', count: { $sum: 1 } } },
    ]);

    const countMap = new Map();
    headcounts.forEach((h) => countMap.set(String(h._id), h.count));

    const enriched = departments.map((dept) => {
      const doc = dept.toObject();
      doc.headCount = countMap.get(String(dept._id)) || 0;
      return doc;
    });

    return res.json({ success: true, data: enriched });
  } catch (err) {
    return res.status(500).json({ error: 'server_error', message: err.message });
  }
});

// GET /api/v1/teams
router.get('/teams', authMiddleware, async (req, res) => {
  try {
    const query = { companyId: req.authScope.companyId, status: 'active' };
    if (req.query.departmentId) {
      query.departmentId = req.query.departmentId;
    }

    const teams = await Team.find(query)
      .populate('departmentId', 'name code')
      .populate('leadId', 'fullName email')
      .sort({ name: 1 });

    return res.json({ success: true, data: teams });
  } catch (err) {
    return res.status(500).json({ error: 'server_error', message: err.message });
  }
});

export default router;
