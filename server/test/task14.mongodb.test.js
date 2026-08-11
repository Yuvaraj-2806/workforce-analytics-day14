import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { connectDB, disconnectDB, Company, Location, Department, Employee, User, AttendanceRecord } from '../src/db.js';
import { runSeeder } from '../src/seed.js';

let app;
let adminToken;
let hrToken;
let managerToken;
let teamLeadToken;
let employeeToken;

beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  process.env.MONGODB_URI = 'memory';
  await connectDB('memory');
  await runSeeder({ reset: true });
  app = createApp();

  // Login all 5 roles
  const [admRes, hrRes, mgrRes, tlRes, empRes] = await Promise.all([
    request(app).post('/api/v1/auth/login').send({ email: 'admin@enterprise.com', password: 'password123' }),
    request(app).post('/api/v1/auth/login').send({ email: 'hr@enterprise.com', password: 'password123' }),
    request(app).post('/api/v1/auth/login').send({ email: 'manager@enterprise.com', password: 'password123' }),
    request(app).post('/api/v1/auth/login').send({ email: 'teamlead@enterprise.com', password: 'password123' }),
    request(app).post('/api/v1/auth/login').send({ email: 'employee@enterprise.com', password: 'password123' }),
  ]);

  adminToken = admRes.body.accessToken;
  hrToken = hrRes.body.accessToken;
  managerToken = mgrRes.body.accessToken;
  teamLeadToken = tlRes.body.accessToken;
  employeeToken = empRes.body.accessToken;
}, 30000);

afterAll(async () => {
  await disconnectDB();
});

describe('Phase 2 & 4: Database & 250-Employee Seeder Validation', () => {
  it('has exactly 1 active company', async () => {
    const companies = await Company.find();
    expect(companies).toHaveLength(1);
    expect(companies[0].code).toBe('ENT');
  });

  it('has exactly 5 locations with exact required employee distribution (250 total)', async () => {
    const locations = await Location.find().sort({ code: 1 });
    expect(locations).toHaveLength(5);

    const counts = {};
    for (const loc of locations) {
      const empCount = await Employee.countDocuments({ locationId: loc._id });
      counts[loc.code] = empCount;
    }

    expect(counts['HYD']).toBe(70);
    expect(counts['VSP']).toBe(40);
    expect(counts['CHN']).toBe(50);
    expect(counts['BLR']).toBe(60);
    expect(counts['KOC']).toBe(30);

    const totalEmployees = await Employee.countDocuments();
    expect(totalEmployees).toBe(250);
  });

  it('has 7 departments with valid relationships', async () => {
    const depts = await Department.find();
    expect(depts).toHaveLength(7);
  });
});

describe('Phase 5: Health & Auth APIs', () => {
  it('GET /api/v1/health returns healthy database status', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.database.connected).toBe(true);
  });

  it('POST /api/v1/auth/login validates credentials and issues JWT', async () => {
    const res = await request(app).post('/api/v1/auth/login').send({
      email: 'admin@enterprise.com',
      password: 'password123',
    });
    expect(res.status).toBe(200);
    expect(res.body.accessToken).toBeDefined();
    expect(res.body.user.role).toBe('Admin');
    expect(res.body.user.passwordHash).toBeUndefined();
  });

  it('POST /api/v1/auth/refresh rotates refresh tokens safely', async () => {
    const loginRes = await request(app).post('/api/v1/auth/login').send({
      email: 'employee@enterprise.com',
      password: 'password123',
    });
    const { refreshToken } = loginRes.body;

    const refreshRes = await request(app).post('/api/v1/auth/refresh').send({ refreshToken });
    expect(refreshRes.status).toBe(200);
    expect(refreshRes.body.accessToken).toBeDefined();
    expect(refreshRes.body.refreshToken).toBeDefined();
    expect(refreshRes.body.refreshToken).not.toBe(refreshToken);
  });
});

describe('Phase 8 & 9: Strict Backend RBAC Scoping', () => {
  it('Admin can view all 250 employees', async () => {
    const res = await request(app)
      .get('/api/v1/employees?limit=250')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.pagination.total).toBe(250);
  }, 15000);

  it('Manager is scoped strictly to assigned department', async () => {
    const res = await request(app)
      .get('/api/v1/employees?limit=100')
      .set('Authorization', `Bearer ${managerToken}`);
    expect(res.status).toBe(200);
    expect(res.body.pagination.total).toBeLessThan(250);
    // Every returned employee belongs to manager department
    for (const emp of res.body.data) {
      expect(emp.departmentId.name).toBe('Engineering');
    }
  });

  it('Employee is strictly scoped to personal record', async () => {
    const res = await request(app)
      .get('/api/v1/employees')
      .set('Authorization', `Bearer ${employeeToken}`);
    expect(res.status).toBe(200);
    expect(res.body.pagination.total).toBe(1);
  });

  it('Rejects cross-department unauthorized access with 403 Forbidden', async () => {
    // Find an HR employee
    const hrDept = await Department.findOne({ name: 'Human Resources' });
    const hrEmp = await Employee.findOne({ departmentId: hrDept._id });

    // Engineering Manager attempts to access HR Employee profile directly
    const res = await request(app)
      .get(`/api/v1/employees/${hrEmp._id}`)
      .set('Authorization', `Bearer ${managerToken}`);
    expect(res.status).toBe(403);
    expect(res.body.error).toBe('forbidden');
  });
});

describe('Phase 5 & 7: MongoDB Aggregation Analytics Pipelines', () => {
  it('GET /api/v1/analytics/workforce returns aggregated metrics', async () => {
    const res = await request(app)
      .get('/api/v1/analytics/workforce')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.totalEmployees).toBe(250);
    expect(res.body.data.activeEmployees).toBeGreaterThan(0);
    expect(res.body.data.locationDistribution).toHaveLength(5);
  });

  it('GET /api/v1/analytics/hiring returns 12-month trend', async () => {
    const res = await request(app)
      .get('/api/v1/analytics/hiring')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
  });

  it('GET /api/v1/analytics/departments returns headcount and budget per department', async () => {
    const res = await request(app)
      .get('/api/v1/analytics/departments')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
    expect(res.body.data[0].headcount).toBeGreaterThan(0);
  });

  it('GET /api/v1/analytics/attendance returns company attendance stats', async () => {
    const res = await request(app)
      .get('/api/v1/analytics/attendance')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.onTimeRate).toBeDefined();
  });
});

describe('Phase 6: Smart Attendance State Machine, Geofencing & Idempotency', () => {
  it('executes complete attendance cycle: CheckIn -> Break -> Resume -> CheckOut', async () => {
    // 1. Create a fresh test user
    const company = await Company.findOne();
    const loc = await Location.findOne({ code: 'HYD' });
    const dept = await Department.findOne();

    const emp = await Employee.create({
      companyId: company._id,
      employeeCode: 'EMP-TEST99',
      firstName: 'Cycle',
      lastName: 'Tester',
      fullName: 'Cycle Tester',
      email: 'cycle.test@enterprise.com',
      companyEmail: 'cycle.test@enterprise.com',
      locationId: loc._id,
      departmentId: dept._id,
      roleName: 'QA Engineer',
      hireDate: new Date(),
    });

    const user = await User.create({
      companyId: company._id,
      employeeId: emp._id,
      name: 'Cycle Tester',
      email: 'cycle.test@enterprise.com',
      passwordHash: 'hash',
      role: 'Employee',
      status: 'active',
    });

    const loginRes = await request(app).post('/api/v1/auth/login').send({
      email: 'cycle.test@enterprise.com',
      password: 'password123',
    });
    // Use token directly
    const testToken = (await import('../src/auth.js')).signAccessToken(user);

    // 1. Check-In with valid Hyderabad coordinates
    const checkInRes = await request(app)
      .post('/api/v1/attendance/check-in')
      .set('Authorization', `Bearer ${testToken}`)
      .send({
        latitude: 17.3850,
        longitude: 78.4867,
        accuracyMeters: 10,
      });
    expect(checkInRes.status).toBe(200);
    expect(checkInRes.body.data.status).toBe('working');

    // 2. Duplicate check-in rejected with 409 Conflict
    const dupRes = await request(app)
      .post('/api/v1/attendance/check-in')
      .set('Authorization', `Bearer ${testToken}`)
      .send({
        latitude: 17.3850,
        longitude: 78.4867,
      });
    expect(dupRes.status).toBe(409);

    // 3. Start Break
    const breakRes = await request(app)
      .post('/api/v1/attendance/break')
      .set('Authorization', `Bearer ${testToken}`)
      .send({ reason: 'Coffee break' });
    expect(breakRes.status).toBe(200);
    expect(breakRes.body.data.session.status).toBe('on_break');

    // 4. Resume
    const resumeRes = await request(app)
      .post('/api/v1/attendance/resume')
      .set('Authorization', `Bearer ${testToken}`)
      .send({});
    expect(resumeRes.status).toBe(200);
    expect(resumeRes.body.data.status).toBe('working');

    // 5. Check-Out
    const checkOutRes = await request(app)
      .post('/api/v1/attendance/check-out')
      .set('Authorization', `Bearer ${testToken}`)
      .send({});
    expect(checkOutRes.status).toBe(200);
    expect(checkOutRes.body.data.status).toBe('checked_out');
  });

  it('rejects check-in outside authorized geofence for office policy', async () => {
    const company = await Company.findOne();
    const loc = await Location.findOne({ code: 'HYD' });
    const dept = await Department.findOne();

    const emp = await Employee.create({
      companyId: company._id,
      employeeCode: 'EMP-GEO01',
      firstName: 'Geo',
      lastName: 'Tester',
      fullName: 'Geo Tester',
      email: 'geo.test@enterprise.com',
      companyEmail: 'geo.test@enterprise.com',
      locationId: loc._id,
      departmentId: dept._id,
      roleName: 'QA Engineer',
      hireDate: new Date(),
    });

    const user = await User.create({
      companyId: company._id,
      employeeId: emp._id,
      name: 'Geo Tester',
      email: 'geo.test@enterprise.com',
      passwordHash: 'hash',
      role: 'Employee',
      status: 'active',
    });

    const testToken = (await import('../src/auth.js')).signAccessToken(user);

    // Coordinate in London while assigned to India office
    const res = await request(app)
      .post('/api/v1/attendance/check-in')
      .set('Authorization', `Bearer ${testToken}`)
      .send({
        latitude: 51.5074,
        longitude: -0.1278,
        accuracyMeters: 10,
      });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('GEOFENCE_VIOLATION');
  });
});

describe('Phase 6: Attendance Corrections & Approvals', () => {
  it('submits correction and allows Manager approval', async () => {
    const mgrUser = await User.findOne({ email: 'manager@enterprise.com' });
    const empInDept = await Employee.findOne({ departmentId: mgrUser.departmentId });

    let user = await User.findOne({ employeeId: empInDept._id });
    if (!user) {
      user = await User.create({
        companyId: mgrUser.companyId,
        employeeId: empInDept._id,
        name: empInDept.fullName,
        email: empInDept.email,
        passwordHash: 'hash',
        role: 'Employee',
        departmentId: empInDept.departmentId,
        status: 'active',
      });
    }
    const empToken = (await import('../src/auth.js')).signAccessToken(user);

    // Submit correction
    const submitRes = await request(app)
      .post('/api/v1/attendance/corrections')
      .set('Authorization', `Bearer ${empToken}`)
      .send({
        workDate: '2026-08-01',
        requestedCheckIn: '2026-08-01T09:00:00.000Z',
        requestedCheckOut: '2026-08-01T18:00:00.000Z',
        reason: 'Forgot badge at home',
      });
    expect(submitRes.status).toBe(201);
    const corrId = submitRes.body.data._id;

    // Manager approves
    const approveRes = await request(app)
      .patch(`/api/v1/attendance/corrections/${corrId}/approve`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ comment: 'Approved. Please remember badge next time.' });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data.status).toBe('approved');
  });
});
