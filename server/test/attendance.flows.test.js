import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { loginAs, USERS } from './helpers.js';

let app;
let tokens = {};

beforeAll(async () => {
  app = createApp();
  for (const [key, email] of Object.entries(USERS)) {
    tokens[key] = await loginAs(app, email);
  }
});

afterEach(() => {
  vi.useRealTimers();
});

function auth(token) {
  return { Authorization: `Bearer ${token}` };
}

describe('late arrival and overtime calculation', () => {
  it('marks a check-in after the grace period as late, and a 10h day as overtime', async () => {
    // usr-mgr (David Kim, Engineering) is on the Regular shift: 09:00-17:30, 15min grace.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-08-10T09:40:00.000Z')); // 25 min late
    const t1 = await loginAs(app, USERS.managerEng); // token minted at the faked instant

    // David Kim is on the 'office' attendance policy, so a valid in-geofence
    // location is required -- this exercises the lateness math without
    // tripping the geofence rejection this task added.
    const checkIn = await request(app)
      .post('/api/attendance/check-in')
      .set(auth(t1))
      .send({ lat: 37.7749, lng: -122.4194, accuracy: 10, idempotencyKey: 'late-checkin-1' });
    expect(checkIn.status).toBe(201);
    expect(checkIn.body.session.isLate).toBe(true);
    expect(checkIn.body.session.lateMinutes).toBe(25);

    vi.setSystemTime(new Date('2026-08-10T19:45:00.000Z')); // ~10h05m later -> overtime
    const t2 = await loginAs(app, USERS.managerEng);
    const checkOut = await request(app)
      .post('/api/attendance/check-out')
      .set(auth(t2))
      .send({ lat: 37.7749, lng: -122.4194, accuracy: 10, idempotencyKey: 'late-checkout-1' });
    expect(checkOut.status).toBe(200);
    expect(checkOut.body.session.overtimeSeconds).toBeGreaterThan(0);
  });
});

describe('overnight / cross-midnight shift', () => {
  it('correctly computes working hours for a shift that spans midnight', async () => {
    // usr-emp-night (Nadia Popov) is on the Night shift: 22:00-06:00.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-08-11T22:05:00.000Z'));
    const t1 = await loginAs(app, USERS.empNight);

    // Nadia Popov is also on the 'office' policy, so use a valid in-geofence
    // location rather than permissionDenied (which is now rejected for office).
    const checkIn = await request(app)
      .post('/api/attendance/check-in')
      .set(auth(t1))
      .send({ lat: 37.7749, lng: -122.4194, accuracy: 10, idempotencyKey: 'night-checkin-1' });
    expect(checkIn.status).toBe(201);
    expect(checkIn.body.session.isLate).toBe(false);
    expect(checkIn.body.session.workDate).toBe('2026-08-11'); // anchored to the day it started

    vi.setSystemTime(new Date('2026-08-12T06:10:00.000Z')); // next calendar day
    const t2 = await loginAs(app, USERS.empNight);
    const checkOut = await request(app)
      .post('/api/attendance/check-out')
      .set(auth(t2))
      .send({ lat: 37.7749, lng: -122.4194, accuracy: 10, idempotencyKey: 'night-checkout-1' });
    expect(checkOut.status).toBe(200);
    // ~8h05m worked
    expect(checkOut.body.session.workingSeconds).toBeGreaterThan(8 * 3600 - 60);
    expect(checkOut.body.session.workingSeconds).toBeLessThan(8 * 3600 + 600);
  });
});

describe('employee correction request + manager approval/rejection', () => {
  it('lets an employee request a correction and a manager approve it', async () => {
    const req1 = await request(app)
      .post('/api/corrections')
      .set(auth(tokens.emp1))
      .send({ workDate: '2026-08-01', requestedCheckIn: '2026-08-01T09:00:00.000Z', reason: 'Forgot to check in, was on-site.' });
    expect(req1.status).toBe(201);
    const correctionId = req1.body.correction.id;

    const approve = await request(app)
      .post(`/api/corrections/${correctionId}/decision`)
      .set(auth(tokens.managerEng))
      .send({ status: 'approved', comment: 'Confirmed via badge logs.' });
    expect(approve.status).toBe(200);
    expect(approve.body.correction.status).toBe('approved');
  });

  it('lets a manager reject a correction with a comment', async () => {
    const req1 = await request(app)
      .post('/api/corrections')
      .set(auth(tokens.emp2))
      .send({ workDate: '2026-08-02', requestedCheckOut: '2026-08-02T18:00:00.000Z', reason: 'Missed check-out.' });
    const rejection = await request(app)
      .post(`/api/corrections/${req1.body.correction.id}/decision`)
      .set(auth(tokens.managerEng))
      .send({ status: 'rejected', comment: 'No supporting evidence provided.' });
    expect(rejection.status).toBe(200);
    expect(rejection.body.correction.status).toBe('rejected');
    expect(rejection.body.correction.reviewer_comment).toBe('No supporting evidence provided.');
  });

  it('blocks a manager from approving a correction from a different department', async () => {
    const req1 = await request(app)
      .post('/api/corrections')
      .set(auth(tokens.empSales))
      .send({ workDate: '2026-08-03', requestedCheckIn: '2026-08-03T09:00:00.000Z', reason: 'System outage.' });
    // managerEng (Engineering) tries to approve a Sales employee's request.
    const res = await request(app)
      .post(`/api/corrections/${req1.body.correction.id}/decision`)
      .set(auth(tokens.managerEng))
      .send({ status: 'approved' });
    expect(res.status).toBe(403);
  });
});

describe('different client timezones do not affect server-side date logic', () => {
  it('anchors work_date and lateness purely to server UTC time, regardless of what a client timezone would compute', async () => {
    // A client in UTC+14 (e.g. Kiribati) or UTC-11 could locally compute a
    // different calendar date than the server; the API must ignore any
    // client-side date/time entirely and rely only on the server clock.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-08-13T00:15:00.000Z'));
    const t1 = await loginAs(app, USERS.empSales);
    // liam.chen (empSales) is on the 'office' policy, so a valid in-geofence
    // location is required.
    const res = await request(app)
      .post('/api/attendance/check-in')
      .set(auth(t1))
      .send({ lat: 37.7749, lng: -122.4194, accuracy: 10, idempotencyKey: 'tz-checkin-1', clientLocalDate: '2026-08-12' });
    expect(res.status).toBe(201);
    expect(res.body.session.workDate).toBe('2026-08-13'); // server date, not the client's local date
  });
});

describe('expired session handling', () => {
  it('rejects requests once the JWT has expired', async () => {
    // Sign a token that is already expired to simulate a stale/expired session.
    const jwt = await import('jsonwebtoken');
    const expired = jwt.default.sign({ sub: 'usr-emp-1', role: 'Employee', department: 'Engineering' }, 'test-secret', { expiresIn: -10 });
    const res = await request(app).get('/api/attendance/me').set('Authorization', `Bearer ${expired}`);
    expect(res.status).toBe(401);
    expect(res.body.error).toBe('session_expired');
  });
});

describe('daily/weekly/monthly summary for dashboards', () => {
  it('returns bucketed aggregates for each period', async () => {
    for (const period of ['daily', 'weekly', 'monthly']) {
      const res = await request(app).get(`/api/attendance/summary?period=${period}`).set(auth(tokens.hr));
      expect(res.status).toBe(200);
      expect(res.body.period).toBe(period);
      expect(Array.isArray(res.body.buckets)).toBe(true);
    }
  });
});
