import express from 'express';
import {
  Employee,
  AttendanceRecord,
  PerformanceRecord,
  ProductivityRecord,
  EmployeeSkill,
  Skill,
  Department,
  Location,
  Team,
  Task,
} from '../db.js';
import { authMiddleware } from '../auth.js';

const router = express.Router();

function buildScopeMatch(authScope, extraMatch = {}) {
  const { role, companyId, departmentId, teamId, employeeId } = authScope;
  const match = { companyId, ...extraMatch };

  if (role === 'Manager') {
    match.departmentId = departmentId;
  } else if (role === 'TeamLead') {
    match.teamId = teamId;
  } else if (role === 'Employee') {
    match._id = employeeId;
  }

  return match;
}

// 1. GET /api/v1/analytics/workforce
router.get('/workforce', authMiddleware, async (req, res) => {
  try {
    const scopeMatch = buildScopeMatch(req.authScope);

    const now = new Date('2026-08-01T00:00:00.000Z');
    const ninetyDaysAgo = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);

    const [stats] = await Employee.aggregate([
      { $match: scopeMatch },
      {
        $group: {
          _id: null,
          totalEmployees: { $sum: 1 },
          activeEmployees: {
            $sum: { $cond: [{ $eq: ['$employmentStatus', 'active'] }, 1, 0] },
          },
          terminatedEmployees: {
            $sum: { $cond: [{ $eq: ['$employmentStatus', 'terminated'] }, 1, 0] },
          },
          newHiresLast90Days: {
            $sum: { $cond: [{ $gte: ['$hireDate', ninetyDaysAgo] }, 1, 0] },
          },
          highRiskCount: {
            $sum: { $cond: [{ $eq: ['$riskLevel', 'high'] }, 1, 0] },
          },
          avgPerformanceScore: { $avg: '$performanceScore' },
          avgTrainingCompletion: { $avg: '$trainingCompletion' },
          avgSalary: { $avg: '$salary' },
          avgExperienceYears: { $avg: '$experienceYears' },
        },
      },
    ]);

    const total = stats?.totalEmployees || 0;
    const active = stats?.activeEmployees || 0;
    const terminated = stats?.terminatedEmployees || 0;
    const attritionRate = total > 0 ? Number(((terminated / total) * 100).toFixed(1)) : 0;

    // Location distribution
    const locationDist = await Employee.aggregate([
      { $match: scopeMatch },
      { $group: { _id: '$locationId', count: { $sum: 1 } } },
      { $lookup: { from: 'locations', localField: '_id', foreignField: '_id', as: 'loc' } },
      { $unwind: '$loc' },
      { $project: { name: '$loc.city', code: '$loc.code', count: 1 } },
      { $sort: { count: -1 } },
    ]);

    // Risk level distribution
    const riskDist = await Employee.aggregate([
      { $match: scopeMatch },
      { $group: { _id: '$riskLevel', count: { $sum: 1 } } },
      { $project: { riskLevel: '$_id', count: 1, _id: 0 } },
    ]);

    return res.json({
      success: true,
      data: {
        totalEmployees: total,
        activeEmployees: active,
        newHiresLast90Days: stats?.newHiresLast90Days || 0,
        attritionRate,
        highRiskCount: stats?.highRiskCount || 0,
        avgPerformanceScore: Number((stats?.avgPerformanceScore || 0).toFixed(1)),
        avgTrainingCompletion: Number((stats?.avgTrainingCompletion || 0).toFixed(1)),
        avgSalary: Math.round(stats?.avgSalary || 0),
        avgExperienceYears: Number((stats?.avgExperienceYears || 0).toFixed(1)),
        locationDistribution: locationDist,
        riskDistribution: riskDist,
      },
    });
  } catch (err) {
    return res.status(500).json({ error: 'server_error', message: err.message });
  }
});

// 2. GET /api/v1/analytics/roles (Role Distribution)
router.get('/roles', authMiddleware, async (req, res) => {
  try {
    const scopeMatch = buildScopeMatch(req.authScope);

    const rolesData = await Employee.aggregate([
      { $match: scopeMatch },
      {
        $group: {
          _id: '$roleName',
          count: { $sum: 1 },
          avgSalary: { $avg: '$salary' },
          avgExperience: { $avg: '$experienceYears' },
          highRiskCount: { $sum: { $cond: [{ $eq: ['$riskLevel', 'high'] }, 1, 0] } },
        },
      },
      {
        $project: {
          roleName: '$_id',
          count: 1,
          avgSalary: { $round: ['$avgSalary', 0] },
          avgExperience: { $round: ['$avgExperience', 1] },
          highRiskCount: 1,
          _id: 0,
        },
      },
      { $sort: { count: -1 } },
    ]);

    return res.json({ success: true, data: rolesData });
  } catch (err) {
    return res.status(500).json({ error: 'server_error', message: err.message });
  }
});

// 3. GET /api/v1/analytics/employment-status (Status & Work Mode Breakdown)
router.get('/employment-status', authMiddleware, async (req, res) => {
  try {
    const scopeMatch = buildScopeMatch(req.authScope);

    const [typeDist, modeDist] = await Promise.all([
      Employee.aggregate([
        { $match: scopeMatch },
        { $group: { _id: '$employmentType', count: { $sum: 1 } } },
        { $project: { type: '$_id', count: 1, _id: 0 } },
        { $sort: { count: -1 } },
      ]),
      Employee.aggregate([
        { $match: scopeMatch },
        { $group: { _id: '$workMode', count: { $sum: 1 } } },
        { $project: { mode: '$_id', count: 1, _id: 0 } },
        { $sort: { count: -1 } },
      ]),
    ]);

    return res.json({
      success: true,
      data: {
        employmentTypes: typeDist,
        workModes: modeDist,
      },
    });
  } catch (err) {
    return res.status(500).json({ error: 'server_error', message: err.message });
  }
});

// 4. GET /api/v1/analytics/risk (Attrition & Burnout Risk)
router.get('/risk', authMiddleware, async (req, res) => {
  try {
    const scopeMatch = buildScopeMatch(req.authScope);

    const riskByDept = await Employee.aggregate([
      { $match: scopeMatch },
      {
        $group: {
          _id: { dept: '$departmentId', risk: '$riskLevel' },
          count: { $sum: 1 },
        },
      },
      {
        $lookup: { from: 'departments', localField: '_id.dept', foreignField: '_id', as: 'dept' },
      },
      { $unwind: '$dept' },
      {
        $group: {
          _id: '$dept.name',
          lowRisk: { $sum: { $cond: [{ $eq: ['$_id.risk', 'low'] }, '$count', 0] } },
          mediumRisk: { $sum: { $cond: [{ $eq: ['$_id.risk', 'medium'] }, '$count', 0] } },
          highRisk: { $sum: { $cond: [{ $eq: ['$_id.risk', 'high'] }, '$count', 0] } },
          total: { $sum: '$count' },
        },
      },
      { $sort: { highRisk: -1 } },
    ]);

    const highRiskEmployees = await Employee.find({ ...scopeMatch, riskLevel: 'high' })
      .select('fullName employeeCode roleName departmentId locationId performanceScore salary')
      .populate('departmentId', 'name')
      .populate('locationId', 'city')
      .limit(10)
      .lean();

    return res.json({
      success: true,
      data: {
        departmentRiskMatrix: riskByDept,
        topHighRiskEmployees: highRiskEmployees,
      },
    });
  } catch (err) {
    return res.status(500).json({ error: 'server_error', message: err.message });
  }
});

// 5. GET /api/v1/analytics/skill-gap (Skills Coverage & Gap Matrix)
router.get('/skill-gap', authMiddleware, async (req, res) => {
  try {
    const { companyId } = req.authScope;

    const skillMatrix = await EmployeeSkill.aggregate([
      { $match: { companyId } },
      {
        $lookup: { from: 'skills', localField: 'skillId', foreignField: '_id', as: 'skill' },
      },
      { $unwind: '$skill' },
      {
        $group: {
          _id: '$skill.name',
          category: { $first: '$skill.category' },
          totalCertified: { $sum: { $cond: ['$certified', 1, 0] } },
          expertCount: { $sum: { $cond: [{ $eq: ['$proficiencyLevel', 'Expert'] }, 1, 0] } },
          advancedCount: { $sum: { $cond: [{ $eq: ['$proficiencyLevel', 'Advanced'] }, 1, 0] } },
          intermediateCount: { $sum: { $cond: [{ $eq: ['$proficiencyLevel', 'Intermediate'] }, 1, 0] } },
          beginnerCount: { $sum: { $cond: [{ $eq: ['$proficiencyLevel', 'Beginner'] }, 1, 0] } },
          totalCount: { $sum: 1 },
          avgExperience: { $avg: '$yearsOfExperience' },
        },
      },
      {
        $project: {
          skillName: '$_id',
          category: 1,
          totalCertified: 1,
          expertCount: 1,
          advancedCount: 1,
          intermediateCount: 1,
          beginnerCount: 1,
          totalCount: 1,
          avgExperience: { $round: ['$avgExperience', 1] },
          coveragePercent: { $round: [{ $multiply: [{ $divide: ['$totalCount', 250] }, 100] }, 1] },
          _id: 0,
        },
      },
      { $sort: { totalCount: -1 } },
    ]);

    return res.json({ success: true, data: skillMatrix });
  } catch (err) {
    return res.status(500).json({ error: 'server_error', message: err.message });
  }
});

// 6. GET /api/v1/analytics/team-productivity (16-Team Velocity & Output)
router.get('/team-productivity', authMiddleware, async (req, res) => {
  try {
    const { companyId } = req.authScope;

    const teamProductivity = await Employee.aggregate([
      { $match: { companyId, teamId: { $ne: null } } },
      {
        $group: {
          _id: '$teamId',
          memberCount: { $sum: 1 },
          avgPerformanceScore: { $avg: '$performanceScore' },
          avgTraining: { $avg: '$trainingCompletion' },
        },
      },
      {
        $lookup: { from: 'teams', localField: '_id', foreignField: '_id', as: 'team' },
      },
      { $unwind: '$team' },
      {
        $lookup: { from: 'departments', localField: 'team.departmentId', foreignField: '_id', as: 'dept' },
      },
      { $unwind: '$dept' },
      {
        $project: {
          teamName: '$team.name',
          teamCode: '$team.code',
          departmentName: '$dept.name',
          memberCount: 1,
          avgPerformanceScore: { $round: ['$avgPerformanceScore', 1] },
          avgTraining: { $round: ['$avgTraining', 1] },
          _id: 0,
        },
      },
      { $sort: { avgPerformanceScore: -1 } },
    ]);

    return res.json({ success: true, data: teamProductivity });
  } catch (err) {
    return res.status(500).json({ error: 'server_error', message: err.message });
  }
});

// 7. GET /api/v1/analytics/performance-trends (Quarterly Trajectory)
router.get('/performance-trends', authMiddleware, async (req, res) => {
  try {
    const { companyId } = req.authScope;

    const quarterTrends = await PerformanceRecord.aggregate([
      { $match: { companyId } },
      {
        $group: {
          _id: '$period',
          avgScore: { $avg: '$score' },
          avgRating: { $avg: '$rating' },
          totalEvaluated: { $sum: 1 },
          goalsCompletedAvg: { $avg: '$goalsCompleted' },
        },
      },
      {
        $project: {
          period: '$_id',
          avgScore: { $round: ['$avgScore', 1] },
          avgRating: { $round: ['$avgRating', 2] },
          totalEvaluated: 1,
          goalsCompletedAvg: { $round: ['$goalsCompletedAvg', 1] },
          _id: 0,
        },
      },
      { $sort: { period: 1 } },
    ]);

    return res.json({ success: true, data: quarterTrends });
  } catch (err) {
    return res.status(500).json({ error: 'server_error', message: err.message });
  }
});

// 8. GET /api/v1/analytics/workload (Sprint Tasks & Capacity)
router.get('/workload', authMiddleware, async (req, res) => {
  try {
    const { companyId } = req.authScope;

    const [statusDist, priorityDist] = await Promise.all([
      Task.aggregate([
        { $match: { companyId } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
        { $project: { status: '$_id', count: 1, _id: 0 } },
      ]),
      Task.aggregate([
        { $match: { companyId } },
        { $group: { _id: '$priority', count: { $sum: 1 } } },
        { $project: { priority: '$_id', count: 1, _id: 0 } },
      ]),
    ]);

    return res.json({
      success: true,
      data: {
        taskStatuses: statusDist,
        taskPriorities: priorityDist,
      },
    });
  } catch (err) {
    return res.status(500).json({ error: 'server_error', message: err.message });
  }
});

// 9. GET /api/v1/analytics/attendance-trends (12-Month Longitudinal Attendance)
router.get('/attendance-trends', authMiddleware, async (req, res) => {
  try {
    const { companyId } = req.authScope;

    const monthlyTrends = await AttendanceRecord.aggregate([
      { $match: { companyId } },
      {
        $project: {
          month: { $substr: ['$workDate', 0, 7] }, // 'YYYY-MM'
          isLate: { $cond: ['$isLate', 1, 0] },
          lateMinutes: '$lateMinutes',
          workingMinutes: '$workingMinutes',
          overtimeMinutes: '$overtimeMinutes',
        },
      },
      {
        $group: {
          _id: '$month',
          totalDaysLogged: { $sum: 1 },
          lateDays: { $sum: '$isLate' },
          avgWorkingHours: { $avg: { $divide: ['$workingMinutes', 60] } },
          totalOvertimeHours: { $sum: { $divide: ['$overtimeMinutes', 60] } },
        },
      },
      {
        $project: {
          month: '$_id',
          totalDaysLogged: 1,
          lateDays: 1,
          onTimePercent: {
            $round: [
              {
                $multiply: [
                  { $divide: [{ $subtract: ['$totalDaysLogged', '$lateDays'] }, '$totalDaysLogged'] },
                  100,
                ],
              },
              1,
            ],
          },
          avgWorkingHours: { $round: ['$avgWorkingHours', 1] },
          totalOvertimeHours: { $round: ['$totalOvertimeHours', 1] },
          _id: 0,
        },
      },
      { $sort: { month: 1 } },
    ]);

    return res.json({ success: true, data: monthlyTrends });
  } catch (err) {
    return res.status(500).json({ error: 'server_error', message: err.message });
  }
});

// 10. GET /api/v1/analytics/hiring (12-Month Hiring Velocity)
router.get('/hiring', authMiddleware, async (req, res) => {
  try {
    const scopeMatch = buildScopeMatch(req.authScope);

    const hiringTrend = await Employee.aggregate([
      { $match: scopeMatch },
      {
        $group: {
          _id: {
            $dateToString: { format: '%Y-%m', date: '$hireDate' },
          },
          hires: { $sum: 1 },
          avgSalary: { $avg: '$salary' },
        },
      },
      {
        $project: {
          month: '$_id',
          hires: 1,
          avgSalary: { $round: ['$avgSalary', 0] },
          _id: 0,
        },
      },
      { $sort: { month: 1 } },
    ]);

    return res.json({ success: true, data: hiringTrend });
  } catch (err) {
    return res.status(500).json({ error: 'server_error', message: err.message });
  }
});

// 11. GET /api/v1/analytics/departments
router.get('/departments', authMiddleware, async (req, res) => {
  try {
    const { companyId } = req.authScope;

    const deptStats = await Department.aggregate([
      { $match: { companyId } },
      {
        $lookup: {
          from: 'employees',
          localField: '_id',
          foreignField: 'departmentId',
          as: 'employees',
        },
      },
      {
        $project: {
          name: 1,
          code: 1,
          budget: 1,
          headcount: { $size: '$employees' },
          avgPerformance: { $avg: '$employees.performanceScore' },
          avgSalary: { $avg: '$employees.salary' },
          highRiskCount: {
            $size: {
              $filter: {
                input: '$employees',
                as: 'emp',
                cond: { $eq: ['$$emp.riskLevel', 'high'] },
              },
            },
          },
        },
      },
      { $sort: { headcount: -1 } },
    ]);

    return res.json({ success: true, data: deptStats });
  } catch (err) {
    return res.status(500).json({ error: 'server_error', message: err.message });
  }
});

// 12. GET /api/v1/analytics/skills
router.get('/skills', authMiddleware, async (req, res) => {
  try {
    const { companyId } = req.authScope;

    const skillsData = await EmployeeSkill.aggregate([
      { $match: { companyId } },
      {
        $lookup: {
          from: 'skills',
          localField: 'skillId',
          foreignField: '_id',
          as: 'skillInfo',
        },
      },
      { $unwind: '$skillInfo' },
      {
        $group: {
          _id: '$skillInfo.name',
          category: { $first: '$skillInfo.category' },
          count: { $sum: 1 },
          avgExperienceYears: { $avg: '$yearsOfExperience' },
          certifiedCount: { $sum: { $cond: ['$certified', 1, 0] } },
        },
      },
      {
        $project: {
          name: '$_id',
          category: 1,
          count: 1,
          avgExperienceYears: { $round: ['$avgExperienceYears', 1] },
          certifiedCount: 1,
          _id: 0,
        },
      },
      { $sort: { count: -1 } },
    ]);

    return res.json({ success: true, data: skillsData });
  } catch (err) {
    return res.status(500).json({ error: 'server_error', message: err.message });
  }
});

// 13. GET /api/v1/analytics/attendance
router.get('/attendance', authMiddleware, async (req, res) => {
  try {
    const { companyId } = req.authScope;

    const [summary] = await AttendanceRecord.aggregate([
      { $match: { companyId } },
      {
        $group: {
          _id: null,
          totalRecords: { $sum: 1 },
          lateArrivals: { $sum: { $cond: ['$isLate', 1, 0] } },
          totalLateMinutes: { $sum: '$lateMinutes' },
          earlyDepartures: { $sum: { $cond: ['$isEarlyDeparture', 1, 0] } },
          avgWorkingMinutes: { $avg: '$workingMinutes' },
          totalOvertimeMinutes: { $sum: '$overtimeMinutes' },
        },
      },
    ]);

    const total = summary?.totalRecords || 0;
    const late = summary?.lateArrivals || 0;
    const onTimeRate = total > 0 ? Number((((total - late) / total) * 100).toFixed(1)) : 100;

    return res.json({
      success: true,
      data: {
        totalRecords: total,
        onTimeRate,
        lateArrivals: late,
        avgLateMinutes: late > 0 ? Math.round((summary?.totalLateMinutes || 0) / late) : 0,
        earlyDepartures: summary?.earlyDepartures || 0,
        avgWorkingHours: Number(((summary?.avgWorkingMinutes || 0) / 60).toFixed(1)),
        totalOvertimeHours: Math.round((summary?.totalOvertimeMinutes || 0) / 60),
      },
    });
  } catch (err) {
    return res.status(500).json({ error: 'server_error', message: err.message });
  }
});

// 14. GET /api/v1/analytics/productivity
router.get('/productivity', authMiddleware, async (req, res) => {
  try {
    const { companyId } = req.authScope;

    const productivityStats = await ProductivityRecord.aggregate([
      { $match: { companyId } },
      {
        $group: {
          _id: '$date',
          avgScore: { $avg: '$outputScore' },
          avgActiveHours: { $avg: '$activeHours' },
          totalTasks: { $sum: '$tasksCompleted' },
        },
      },
      {
        $project: {
          date: '$_id',
          avgScore: { $round: ['$avgScore', 1] },
          avgActiveHours: { $round: ['$avgActiveHours', 1] },
          totalTasks: 1,
          _id: 0,
        },
      },
      { $sort: { date: -1 } },
      { $limit: 30 },
    ]);

    return res.json({ success: true, data: productivityStats });
  } catch (err) {
    return res.status(500).json({ error: 'server_error', message: err.message });
  }
});

export default router;
