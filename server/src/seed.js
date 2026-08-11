import {
  connectDB,
  disconnectDB,
  Company,
  Location,
  Department,
  Team,
  User,
  Employee,
  Shift,
  ShiftAssignment,
  AttendanceRecord,
  AttendanceEvent,
  BreakSession,
  CorrectionRequest,
  ApprovalHistory,
  PerformanceRecord,
  ProductivityRecord,
  Skill,
  EmployeeSkill,
  Task,
  LeaveRequest,
  Notification,
  AuditLog,
  IdempotencyRecord,
} from './db.js';
import { hashPassword } from './auth.js';

// 100% Deterministic Mulberry32 Pseudo-Random Number Generator
function createMulberry32(seed = 123456789) {
  let s = seed >>> 0;
  return function () {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Fixed deterministic anchor date for 100% reproducible historical timeline
const ANCHOR_DATE = new Date('2026-08-01T00:00:00.000Z');

const FIRST_NAMES = [
  'Aarav', 'Vivaan', 'Aditya', 'Vihaan', 'Arjun', 'Sai', 'Reyansh', 'Ayaan', 'Krishna', 'Ishaan',
  'Shaurya', 'Atharva', 'Advik', 'Pranav', 'Advaith', 'Kabir', 'Ananya', 'Diya', 'Gauri', 'Isha',
  'Kavya', 'Khushi', 'Mira', 'Navya', 'Pooja', 'Priya', 'Rhea', 'Riya', 'Saanvi', 'Tanvi',
  'Liam', 'Noah', 'Oliver', 'James', 'Elijah', 'William', 'Henry', 'Lucas', 'Benjamin', 'Theodore',
  'Emma', 'Olivia', 'Ava', 'Sophia', 'Isabella', 'Mia', 'Charlotte', 'Amelia', 'Harper', 'Evelyn',
];

const LAST_NAMES = [
  'Sharma', 'Verma', 'Gupta', 'Malhotra', 'Bhatia', 'Saxena', 'Mehta', 'Chopra', 'Kapoor', 'Nair',
  'Iyer', 'Reddy', 'Rao', 'Patel', 'Deshmukh', 'Kulkarni', 'Joshi', 'Menon', 'Pillai', 'Smith',
  'Johnson', 'Williams', 'Brown', 'Jones', 'Garcia', 'Miller', 'Davis', 'Rodriguez', 'Martinez', 'Hernandez',
];

export async function runSeeder(options = {}) {
  const isReset = options.reset || process.argv.includes('--reset');
  console.log(`[Seeder] Starting 12-Month Deterministic Seed (Reset: ${isReset ? 'YES' : 'NO'})...`);

  await connectDB(options.uri);

  const rand = createMulberry32(20260801);

  if (isReset) {
    console.log('[Seeder] Clearing existing database collections...');
    await Promise.all([
      Company.deleteMany({}),
      Location.deleteMany({}),
      Department.deleteMany({}),
      Team.deleteMany({}),
      User.deleteMany({}),
      Employee.deleteMany({}),
      Shift.deleteMany({}),
      ShiftAssignment.deleteMany({}),
      AttendanceRecord.deleteMany({}),
      AttendanceEvent.deleteMany({}),
      BreakSession.deleteMany({}),
      CorrectionRequest.deleteMany({}),
      ApprovalHistory.deleteMany({}),
      PerformanceRecord.deleteMany({}),
      ProductivityRecord.deleteMany({}),
      Skill.deleteMany({}),
      EmployeeSkill.deleteMany({}),
      Task.deleteMany({}),
      LeaveRequest.deleteMany({}),
      Notification.deleteMany({}),
      AuditLog.deleteMany({}),
      IdempotencyRecord.deleteMany({}),
    ]);
  } else {
    const existingCompany = await Company.findOne({ code: 'ENT' });
    if (existingCompany) {
      console.log('[Seeder] Database already populated. Use --reset to re-seed from scratch.');
      return;
    }
  }

  // 1. Create Company
  const company = await Company.create({
    name: 'Enterprise Workforce Corp',
    code: 'ENT',
    domain: 'enterprise.com',
    status: 'active',
    address: 'Cyber Gateway, Tech City, India',
    contactEmail: 'contact@enterprise.com',
  });
  console.log(`[Seeder] Created Company: ${company.name} (${company.code})`);

  // 2. Create 5 Required Locations with exact employee distribution quotas
  const locationConfigs = [
    { code: 'HYD', name: 'Hyderabad (HQ)', city: 'Hyderabad', count: 70, lat: 17.3850, lng: 78.4867, radius: 300 },
    { code: 'VSP', name: 'Visakhapatnam Office', city: 'Visakhapatnam', count: 40, lat: 17.6868, lng: 83.2185, radius: 300 },
    { code: 'CHN', name: 'Chennai Tech Hub', city: 'Chennai', count: 50, lat: 13.0827, lng: 80.2707, radius: 300 },
    { code: 'BLR', name: 'Bengaluru Development Center', city: 'Bengaluru', count: 60, lat: 12.9716, lng: 77.5946, radius: 300 },
    { code: 'KOC', name: 'Kochi Branch', city: 'Kochi', count: 30, lat: 9.9312, lng: 76.2673, radius: 300 },
  ];

  const locationsMap = new Map();
  for (const loc of locationConfigs) {
    const doc = await Location.create({
      companyId: company._id,
      code: loc.code,
      name: loc.name,
      city: loc.city,
      country: 'India',
      latitude: loc.lat,
      longitude: loc.lng,
      geofenceRadiusMeters: loc.radius,
      status: 'active',
    });
    locationsMap.set(loc.code, doc);
  }
  console.log(`[Seeder] Created 5 Locations (Total Quota: 250 Employees).`);

  // 3. Create 7 Required Departments
  const deptConfigs = [
    { code: 'ENG', name: 'Engineering', budget: 3500000 },
    { code: 'HR', name: 'Human Resources', budget: 800000 },
    { code: 'FIN', name: 'Finance', budget: 950000 },
    { code: 'SAL', name: 'Sales', budget: 1800000 },
    { code: 'MKT', name: 'Marketing', budget: 1200000 },
    { code: 'OPS', name: 'Operations', budget: 1100000 },
    { code: 'CS', name: 'Customer Support', budget: 900000 },
  ];

  const deptsMap = new Map();
  for (const d of deptConfigs) {
    const doc = await Department.create({
      companyId: company._id,
      code: d.code,
      name: d.name,
      budget: d.budget,
      description: `${d.name} strategic operations unit`,
      status: 'active',
    });
    deptsMap.set(d.name, doc);
  }

  // 4. Create 16 Operational Teams
  const teamConfigs = [
    { code: 'ENG-FE', name: 'Frontend Architecture', dept: 'Engineering' },
    { code: 'ENG-BE', name: 'Backend Platform', dept: 'Engineering' },
    { code: 'ENG-DEV', name: 'DevOps & SRE', dept: 'Engineering' },
    { code: 'ENG-QA', name: 'Quality Assurance', dept: 'Engineering' },
    { code: 'HR-OPS', name: 'People Operations', dept: 'Human Resources' },
    { code: 'HR-TAL', name: 'Talent Acquisition', dept: 'Human Resources' },
    { code: 'FIN-ACC', name: 'Financial Accounting', dept: 'Finance' },
    { code: 'FIN-AUD', name: 'Internal Audit & Tax', dept: 'Finance' },
    { code: 'SAL-ENT', name: 'Enterprise Accounts', dept: 'Sales' },
    { code: 'SAL-SMB', name: 'Commercial Sales', dept: 'Sales' },
    { code: 'MKT-GRW', name: 'Growth Marketing', dept: 'Marketing' },
    { code: 'MKT-PRD', name: 'Product Marketing', dept: 'Marketing' },
    { code: 'OPS-IT', name: 'IT Infrastructure', dept: 'Operations' },
    { code: 'OPS-SEC', name: 'Security & Compliance', dept: 'Operations' },
    { code: 'CS-TIER1', name: 'Customer Support Tier 1', dept: 'Customer Support' },
    { code: 'CS-SUCC', name: 'Client Success Management', dept: 'Customer Support' },
  ];

  const teamsMap = new Map();
  for (const t of teamConfigs) {
    const deptDoc = deptsMap.get(t.dept);
    const doc = await Team.create({
      companyId: company._id,
      departmentId: deptDoc._id,
      code: t.code,
      name: t.name,
      description: `${t.name} operational focus group`,
      status: 'active',
    });
    teamsMap.set(t.code, doc);
  }

  // 5. Create Shifts
  const regularShift = await Shift.create({
    companyId: company._id,
    name: 'Regular Day Shift (09:00 - 18:00)',
    code: 'SH-REG',
    type: 'regular',
    startTime: '09:00',
    endTime: '18:00',
    gracePeriodMinutes: 15,
    fullDayHours: 8,
    overtimeThresholdHours: 9,
    isCrossMidnight: false,
  });

  const flexibleShift = await Shift.create({
    companyId: company._id,
    name: 'Flexible Core Shift (10:00 - 19:00)',
    code: 'SH-FLEX',
    type: 'flexible',
    startTime: '10:00',
    endTime: '19:00',
    gracePeriodMinutes: 30,
    fullDayHours: 8,
    overtimeThresholdHours: 9,
    isCrossMidnight: false,
  });

  const nightShift = await Shift.create({
    companyId: company._id,
    name: 'Overnight Global Shift (22:00 - 06:00)',
    code: 'SH-NIGHT',
    type: 'cross_midnight',
    startTime: '22:00',
    endTime: '06:00',
    gracePeriodMinutes: 15,
    fullDayHours: 8,
    overtimeThresholdHours: 9,
    isCrossMidnight: true,
  });

  // 6. Create Skills Catalog (13 Competencies)
  const skillDefs = [
    { name: 'React', category: 'Frontend' },
    { name: 'TypeScript', category: 'Frontend' },
    { name: 'Node.js', category: 'Backend' },
    { name: 'Python', category: 'Backend' },
    { name: 'Docker & Kubernetes', category: 'DevOps' },
    { name: 'AWS Cloud', category: 'DevOps' },
    { name: 'MongoDB', category: 'Data' },
    { name: 'PostgreSQL', category: 'Data' },
    { name: 'Talent Sourcing', category: 'HR' },
    { name: 'Financial Modeling', category: 'Finance' },
    { name: 'Enterprise Sales', category: 'Sales' },
    { name: 'Product Marketing', category: 'Marketing' },
    { name: 'Customer Success', category: 'Support' },
  ];

  const skillsList = [];
  for (const s of skillDefs) {
    const created = await Skill.create({
      companyId: company._id,
      name: s.name,
      category: s.category,
    });
    skillsList.push(created);
  }

  // 7. Seed exactly 250 Employees
  const passwordHash = await hashPassword('password123');
  const allEmployees = [];
  let empCounter = 1;
  const deptList = Array.from(deptsMap.values());
  const teamList = Array.from(teamsMap.values());

  for (const loc of locationConfigs) {
    const locationDoc = locationsMap.get(loc.code);

    for (let i = 0; i < loc.count; i++) {
      const codeStr = `EMP-${String(empCounter).padStart(5, '0')}`;
      const fName = FIRST_NAMES[Math.floor(rand() * FIRST_NAMES.length)];
      const lName = LAST_NAMES[Math.floor(rand() * LAST_NAMES.length)];
      const fullName = `${fName} ${lName}`;
      const email = `${fName.toLowerCase()}.${lName.toLowerCase()}.${empCounter}@enterprise.com`;

      const dept = deptList[Math.floor(rand() * deptList.length)];
      const deptTeams = teamList.filter((t) => String(t.departmentId) === String(dept._id));
      const team = deptTeams.length > 0 ? deptTeams[Math.floor(rand() * deptTeams.length)] : null;

      const roleNames = {
        Engineering: ['Staff Engineer', 'Senior Software Engineer', 'Software Engineer', 'Frontend Engineer', 'Backend Developer', 'QA Lead'],
        'Human Resources': ['HR Director', 'Talent Partner', 'HR Generalist', 'Recruiter'],
        Finance: ['Finance Controller', 'Senior Accountant', 'Financial Analyst'],
        Sales: ['Account Executive', 'Sales Director', 'Sales Representative'],
        Marketing: ['Marketing Director', 'Content Strategist', 'Growth Specialist'],
        Operations: ['Operations Manager', 'IT Support Specialist', 'Systems Administrator'],
        'Customer Support': ['Support Team Lead', 'Support Specialist', 'Customer Success Associate'],
      };

      const deptRoles = roleNames[dept.name] || ['Specialist'];
      const roleName = deptRoles[Math.floor(rand() * deptRoles.length)];

      const workModes = ['office', 'office', 'hybrid', 'remote'];
      const workMode = workModes[Math.floor(rand() * workModes.length)];

      const riskLevels = ['low', 'low', 'low', 'medium', 'high'];
      const riskLevel = riskLevels[Math.floor(rand() * riskLevels.length)];

      const hireMonthsAgo = Math.floor(rand() * 36) + 1;
      const hireDate = new Date(ANCHOR_DATE.getTime() - hireMonthsAgo * 30 * 24 * 60 * 60 * 1000);

      const perfScore = Math.floor(rand() * 35) + 65; // 65 - 100
      const trainComp = Math.floor(rand() * 40) + 60; // 60 - 100
      const salary = 50000 + Math.floor(rand() * 80000);

      allEmployees.push({
        companyId: company._id,
        employeeCode: codeStr,
        firstName: fName,
        lastName: lName,
        fullName,
        email,
        companyEmail: email,
        phone: `+91 98${Math.floor(10000000 + rand() * 90000000)}`,
        locationId: locationDoc._id,
        departmentId: dept._id,
        teamId: team?._id || null,
        roleName,
        employmentType: rand() > 0.85 ? 'Contract' : rand() > 0.95 ? 'Part-Time' : 'Full-Time',
        employmentStatus: 'active',
        workMode,
        riskLevel,
        hireDate,
        salary,
        performanceScore: perfScore,
        trainingCompletion: trainComp,
        experienceYears: Math.floor(rand() * 10) + 1,
      });

      empCounter++;
    }
  }

  // Insert all 250 employees in batches
  const insertedEmployees = await Employee.insertMany(allEmployees);
  console.log(`[Seeder] Inserted exactly ${insertedEmployees.length} Employee documents!`);

  // Assign Managers
  const managers = insertedEmployees.slice(0, 10);
  for (let i = 0; i < insertedEmployees.length; i++) {
    const mgr = managers[i % managers.length];
    if (String(insertedEmployees[i]._id) !== String(mgr._id)) {
      insertedEmployees[i].managerId = mgr._id;
      await Employee.updateOne({ _id: insertedEmployees[i]._id }, { managerId: mgr._id });
    }
  }

  for (const dept of deptList) {
    const deptEmp = insertedEmployees.find((e) => String(e.departmentId) === String(dept._id));
    if (deptEmp) {
      await Department.updateOne({ _id: dept._id }, { managerId: deptEmp._id });
    }
  }

  // 8. Create Dedicated Accounts for 5 Roles
  const engDept = deptsMap.get('Engineering');
  const hrDept = deptsMap.get('Human Resources');
  const feTeam = teamsMap.get('ENG-FE');

  const devAccounts = [
    {
      name: 'Eleanor Vance (Admin)',
      email: 'admin@enterprise.com',
      role: 'Admin',
      departmentId: engDept._id,
      teamId: feTeam._id,
      employeeId: insertedEmployees[0]._id,
    },
    {
      name: 'Marcus Brody (HR)',
      email: 'hr@enterprise.com',
      role: 'HR',
      departmentId: hrDept._id,
      teamId: null,
      employeeId: insertedEmployees[1]._id,
    },
    {
      name: 'David Kim (Manager)',
      email: 'manager@enterprise.com',
      role: 'Manager',
      departmentId: engDept._id,
      teamId: feTeam._id,
      employeeId: insertedEmployees[2]._id,
    },
    {
      name: 'Alex Turner (Team Lead)',
      email: 'teamlead@enterprise.com',
      role: 'TeamLead',
      departmentId: engDept._id,
      teamId: feTeam._id,
      employeeId: insertedEmployees[3]._id,
    },
    {
      name: 'Sofia Ramirez (Employee)',
      email: 'employee@enterprise.com',
      role: 'Employee',
      departmentId: engDept._id,
      teamId: feTeam._id,
      employeeId: insertedEmployees[4]._id,
    },
  ];

  const allUsers = [];
  for (const dev of devAccounts) {
    const u = await User.create({
      companyId: company._id,
      employeeId: dev.employeeId,
      name: dev.name,
      email: dev.email,
      passwordHash,
      role: dev.role,
      departmentId: dev.departmentId,
      teamId: dev.teamId,
      status: 'active',
    });
    allUsers.push(u);

    await ShiftAssignment.create({
      companyId: company._id,
      userId: u._id,
      employeeId: dev.employeeId,
      shiftId: regularShift._id,
      attendancePolicy: 'office',
      effectiveFrom: new Date('2025-08-01T00:00:00.000Z'),
      effectiveTo: null,
    });
  }

  // Create additional accounts across departments
  for (let i = 5; i < 42; i++) {
    const emp = insertedEmployees[i];
    const u = await User.create({
      companyId: company._id,
      employeeId: emp._id,
      name: emp.fullName,
      email: emp.email,
      passwordHash,
      role: i === 5 ? 'TeamLead' : 'Employee',
      departmentId: emp.departmentId,
      teamId: emp.teamId,
      status: 'active',
    });
    allUsers.push(u);

    // Historical shift assignment
    await ShiftAssignment.create({
      companyId: company._id,
      userId: u._id,
      employeeId: emp._id,
      shiftId: i % 3 === 0 ? nightShift._id : i % 2 === 0 ? flexibleShift._id : regularShift._id,
      attendancePolicy: emp.workMode,
      effectiveFrom: new Date('2025-08-01T00:00:00.000Z'),
      effectiveTo: null,
    });
  }

  console.log(`[Seeder] Seeded ${allUsers.length} active User accounts with roles & shift assignments.`);

  // 9. Generate 12 Full Months (365 Days) of Historical Attendance & Daily Productivity
  console.log('[Seeder] Generating full 12-Month (365 Days) historical attendance and productivity records...');
  const historicalAttendance = [];
  const historicalProductivity = [];

  const sampleUsers = allUsers.slice(0, 30); // 30 active daily logged users across all departments

  // 365 Days historical loop (August 2025 to August 2026)
  for (let dayOffset = 365; dayOffset >= 0; dayOffset--) {
    const d = new Date(ANCHOR_DATE.getTime() - dayOffset * 24 * 60 * 60 * 1000);
    const dayOfWeek = d.getUTCDay();
    if (dayOfWeek === 0 || dayOfWeek === 6) continue; // Skip weekends

    const workDateStr = d.toISOString().split('T')[0];

    for (const u of sampleUsers) {
      const isAbsent = rand() < 0.06; // 6% absenteeism rate
      if (isAbsent) continue;

      const isLate = rand() < 0.14; // 14% lateness rate
      const lateMins = isLate ? Math.floor(rand() * 45) + 10 : 0;

      const checkInDate = new Date(d);
      checkInDate.setUTCHours(9, lateMins, Math.floor(rand() * 59));

      const workHours = 7.5 + (rand() * 2);
      const checkOutDate = new Date(checkInDate.getTime() + workHours * 60 * 60 * 1000);

      const breakMins = 45 + Math.floor(rand() * 30);
      const totalWorkingMins = Math.round(workHours * 60 - breakMins);
      const overtimeMins = Math.max(0, totalWorkingMins - 8 * 60);

      historicalAttendance.push({
        companyId: company._id,
        userId: u._id,
        employeeId: u.employeeId,
        workDate: workDateStr,
        shiftId: regularShift._id,
        status: dayOffset === 0 ? 'working' : 'checked_out',
        checkInTime: checkInDate,
        checkOutTime: dayOffset === 0 ? null : checkOutDate,
        scheduledStartTime: '09:00',
        scheduledEndTime: '18:00',
        totalBreakMinutes: breakMins,
        workingMinutes: totalWorkingMins,
        overtimeMinutes: overtimeMins,
        isLate,
        lateMinutes: lateMins,
        isEarlyDeparture: false,
        earlyDepartureMinutes: 0,
        attendancePolicy: 'office',
        source: 'web',
        checkInAccuracyMeters: 10,
        checkInInGeofence: true,
      });

      // Daily Productivity record
      historicalProductivity.push({
        companyId: company._id,
        employeeId: u.employeeId,
        date: workDateStr,
        activeHours: Number((totalWorkingMins / 60).toFixed(1)),
        tasksCompleted: Math.floor(rand() * 6) + 1,
        outputScore: Math.floor(rand() * 30) + 70,
        productivityPercentage: Math.floor(rand() * 25) + 75,
        focusTimeMinutes: totalWorkingMins - 60,
      });
    }
  }

  // Insert Attendance & Productivity in chunks of 2,000
  for (let i = 0; i < historicalAttendance.length; i += 2000) {
    await AttendanceRecord.insertMany(historicalAttendance.slice(i, i + 2000));
  }
  for (let i = 0; i < historicalProductivity.length; i += 2000) {
    await ProductivityRecord.insertMany(historicalProductivity.slice(i, i + 2000));
  }
  console.log(`[Seeder] Seeded ${historicalAttendance.length} Attendance Records and ${historicalProductivity.length} Productivity Records spanning 12 Months.`);

  // 10. Quarterly Performance Reviews (4 Quarters across 250 Employees = 1,000 records)
  const quarters = ['2025-Q3', '2025-Q4', '2026-Q1', '2026-Q2'];
  const historicalPerformance = [];
  for (const emp of insertedEmployees) {
    for (const q of quarters) {
      historicalPerformance.push({
        companyId: company._id,
        employeeId: emp._id,
        period: q,
        score: Math.floor(rand() * 35) + 65,
        rating: Math.floor(rand() * 2) + 4,
        goalsCompleted: Math.floor(rand() * 3) + 3,
        totalGoals: 5,
        feedback: 'Demonstrates consistent execution, leadership, and operational contribution.',
      });
    }
  }
  for (let i = 0; i < historicalPerformance.length; i += 1000) {
    await PerformanceRecord.insertMany(historicalPerformance.slice(i, i + 1000));
  }
  console.log(`[Seeder] Seeded ${historicalPerformance.length} Quarterly Performance Review records.`);

  // 11. Full Employee Skills Matrix (250 Employees x 4-6 skills)
  const historicalSkills = [];
  for (const emp of insertedEmployees) {
    const numSkills = Math.floor(rand() * 4) + 3;
    const shuffledSkills = [...skillsList].sort(() => rand() - 0.5);
    for (let s = 0; s < numSkills; s++) {
      const skill = shuffledSkills[s];
      historicalSkills.push({
        companyId: company._id,
        employeeId: emp._id,
        skillId: skill._id,
        proficiencyLevel: ['Beginner', 'Intermediate', 'Advanced', 'Expert'][Math.floor(rand() * 4)],
        yearsOfExperience: Math.floor(rand() * 7) + 1,
        certified: rand() > 0.4,
      });
    }
  }
  await EmployeeSkill.insertMany(historicalSkills);
  console.log(`[Seeder] Seeded ${historicalSkills.length} Employee Skill endorsements.`);

  // 12. 12-Month Historical Sprint Tasks (150+ Tasks across 16 Teams)
  const taskStatuses = ['done', 'done', 'done', 'in_progress', 'todo', 'review'];
  const historicalTasks = [];
  for (let t = 0; t < 150; t++) {
    const emp = insertedEmployees[t % insertedEmployees.length];
    const daysAgo = Math.floor(rand() * 300);
    const taskDate = new Date(ANCHOR_DATE.getTime() - daysAgo * 24 * 60 * 60 * 1000);
    const status = taskStatuses[Math.floor(rand() * taskStatuses.length)];

    historicalTasks.push({
      companyId: company._id,
      teamId: emp.teamId,
      assignedTo: emp._id,
      title: `Feature & Pipeline Sprint Objective #${t + 1} (${emp.roleName})`,
      description: 'Implement core deliverables, test coverage, and architecture milestone.',
      status,
      priority: ['low', 'medium', 'high', 'urgent'][Math.floor(rand() * 4)],
      dueDate: new Date(taskDate.getTime() + 14 * 24 * 60 * 60 * 1000),
    });
  }
  await Task.insertMany(historicalTasks);
  console.log(`[Seeder] Seeded ${historicalTasks.length} Sprint Tasks.`);

  // 13. Leave Requests
  await LeaveRequest.create([
    {
      companyId: company._id,
      employeeId: insertedEmployees[3]._id,
      userId: allUsers[3]._id,
      type: 'Annual',
      startDate: '2026-08-15',
      endDate: '2026-08-18',
      totalDays: 4,
      reason: 'Family vacation',
      status: 'pending',
    },
    {
      companyId: company._id,
      employeeId: insertedEmployees[4]._id,
      userId: allUsers[4]._id,
      type: 'Sick',
      startDate: '2026-08-01',
      endDate: '2026-08-02',
      totalDays: 2,
      reason: 'Medical rest',
      status: 'approved',
      managerComment: 'Approved, get well soon!',
    },
  ]);

  // 14. Initial System Audit Log
  await AuditLog.create({
    companyId: company._id,
    actorName: 'System Seeder',
    actorRole: 'System',
    action: '12-Month Deterministic Seeding Completed',
    targetType: 'Company',
    targetId: company._id,
    status: 'Success',
    details: {
      totalEmployees: insertedEmployees.length,
      locations: locationConfigs.map((l) => ({ code: l.code, count: l.count })),
      departmentsCount: deptConfigs.length,
      historySpanMonths: 12,
      totalAttendanceRecords: historicalAttendance.length,
      totalProductivityRecords: historicalProductivity.length,
      totalPerformanceRecords: historicalPerformance.length,
    },
    timestamp: ANCHOR_DATE,
  });

  // Verify Counts & Integrity
  const countSummary = {
    companies: await Company.countDocuments(),
    locations: await Location.countDocuments(),
    departments: await Department.countDocuments(),
    teams: await Team.countDocuments(),
    employees: await Employee.countDocuments(),
    users: await User.countDocuments(),
    shifts: await Shift.countDocuments(),
    attendanceRecords: await AttendanceRecord.countDocuments(),
    performanceRecords: await PerformanceRecord.countDocuments(),
    productivityRecords: await ProductivityRecord.countDocuments(),
    tasks: await Task.countDocuments(),
    skills: await Skill.countDocuments(),
    employeeSkills: await EmployeeSkill.countDocuments(),
  };

  console.log('\n======================================================');
  console.log('✅ 12-MONTH DETERMINISTIC DATABASE SEEDING COMPLETED!');
  console.log('======================================================');
  console.table(countSummary);

  const locBreakdown = await Employee.aggregate([
    { $group: { _id: '$locationId', count: { $sum: 1 } } },
    { $lookup: { from: 'locations', localField: '_id', foreignField: '_id', as: 'loc' } },
    { $unwind: '$loc' },
    { $project: { code: '$loc.code', city: '$loc.city', count: 1 } },
    { $sort: { code: 1 } },
  ]);

  console.log('\n📍 Location Employee Count Verification:');
  console.table(locBreakdown);
  console.log('======================================================\n');

  return countSummary;
}

if (process.argv[1] && process.argv[1].endsWith('seed.js')) {
  runSeeder()
    .then(async () => {
      await disconnectDB();
      process.exit(0);
    })
    .catch(async (err) => {
      console.error('[Seeder] Error during seed:', err);
      await disconnectDB();
      process.exit(1);
    });
}
