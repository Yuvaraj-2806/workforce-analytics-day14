import express from 'express';
import { Employee, EmployeeSkill, PerformanceRecord, AttendanceRecord, isValidObjectId } from '../db.js';
import { authMiddleware } from '../auth.js';

const router = express.Router();

// GET /api/v1/employees
router.get('/', authMiddleware, async (req, res) => {
  try {
    const { role, companyId, departmentId, teamId, employeeId } = req.authScope;

    const filter = { companyId };

    // Strict Backend RBAC Scoping
    if (role === 'Manager') {
      filter.departmentId = departmentId;
    } else if (role === 'TeamLead') {
      filter.teamId = teamId;
    } else if (role === 'Employee') {
      filter._id = employeeId;
    }

    // Additional query filters
    if (req.query.departmentId && (role === 'Admin' || role === 'HR')) {
      filter.departmentId = req.query.departmentId;
    }
    if (req.query.locationId) {
      filter.locationId = req.query.locationId;
    }
    if (req.query.teamId && (role === 'Admin' || role === 'HR' || role === 'Manager')) {
      filter.teamId = req.query.teamId;
    }
    if (req.query.employmentStatus) {
      filter.employmentStatus = req.query.employmentStatus;
    }
    if (req.query.riskLevel) {
      filter.riskLevel = req.query.riskLevel;
    }
    if (req.query.workMode) {
      filter.workMode = req.query.workMode;
    }
    if (req.query.roleName) {
      filter.roleName = req.query.roleName;
    }

    // Search filter
    if (req.query.search) {
      const s = req.query.search.trim();
      filter.$or = [
        { fullName: { $regex: s, $options: 'i' } },
        { email: { $regex: s, $options: 'i' } },
        { employeeCode: { $regex: s, $options: 'i' } },
        { roleName: { $regex: s, $options: 'i' } },
      ];
    }

    // Pagination
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(250, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const skip = (page - 1) * limit;

    // Sorting
    const sortBy = req.query.sortBy || 'fullName';
    const sortDir = req.query.sortDir === 'desc' ? -1 : 1;
    const sort = { [sortBy]: sortDir };

    const [employees, total] = await Promise.all([
      Employee.find(filter)
        .populate('locationId', 'name city code')
        .populate('departmentId', 'name code')
        .populate('teamId', 'name code')
        .populate('managerId', 'fullName email employeeCode')
        .sort(sort)
        .skip(skip)
        .limit(limit)
        .lean(),
      Employee.countDocuments(filter),
    ]);

    return res.json({
      success: true,
      data: employees,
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

// GET /api/v1/employees/:id
router.get('/:id', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ error: 'invalid_id', message: 'Invalid employee ID format' });
    }

    const { role, companyId, departmentId, teamId, employeeId } = req.authScope;

    const employee = await Employee.findOne({ _id: id, companyId })
      .populate('locationId', 'name city code latitude longitude')
      .populate('departmentId', 'name code budget')
      .populate('teamId', 'name code')
      .populate('managerId', 'fullName email employeeCode');

    if (!employee) {
      return res.status(404).json({ error: 'not_found', message: 'Employee not found' });
    }

    // RBAC check on specific employee
    if (role === 'Manager' && String(employee.departmentId?._id) !== String(departmentId)) {
      return res.status(403).json({ error: 'forbidden', message: 'Access to employees outside your department is restricted.' });
    }
    if (role === 'TeamLead' && String(employee.teamId?._id) !== String(teamId)) {
      return res.status(403).json({ error: 'forbidden', message: 'Access to employees outside your team is restricted.' });
    }
    if (role === 'Employee' && String(employee._id) !== String(employeeId)) {
      return res.status(403).json({ error: 'forbidden', message: 'Access to other employees records is restricted.' });
    }

    // Fetch skills and performance records
    const [skills, performanceRecords, recentAttendance] = await Promise.all([
      EmployeeSkill.find({ employeeId: employee._id }).populate('skillId', 'name category'),
      PerformanceRecord.find({ employeeId: employee._id }).sort({ period: -1 }).limit(4),
      AttendanceRecord.find({ employeeId: employee._id }).sort({ workDate: -1 }).limit(10),
    ]);

    return res.json({
      success: true,
      data: {
        ...employee.toObject(),
        skills: skills.map((s) => ({
          id: s._id,
          name: s.skillId?.name,
          category: s.skillId?.category,
          proficiencyLevel: s.proficiencyLevel,
          yearsOfExperience: s.yearsOfExperience,
          certified: s.certified,
        })),
        performanceHistory: performanceRecords,
        recentAttendance,
      },
    });
  } catch (err) {
    return res.status(500).json({ error: 'server_error', message: err.message });
  }
});

export default router;
