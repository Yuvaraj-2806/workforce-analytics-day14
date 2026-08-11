import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { loginAs, USERS } from './helpers.js';

// Coordinates for the seeded "HQ Office" geofence (200m radius) and a point
// far enough away (San Jose) to reliably fall outside it.
const HQ = { lat: 37.7749, lng: -122.4194 };
const FAR_AWAY = { lat: 37.3382, lng: -121.8863 };

let app;
let tokens = {};

beforeAll(async () => {
  app = createApp();
  for (const [key, email] of Object.entries(USERS)) {
    tokens[key] = await loginAs(app, email);
  }
});

function auth(token) {
  return { Authorization: `Bearer ${token}` };
}

describe('office geofencing enforcement (check-in/check-out)', () => {
  it('approves an office check-in and check-out from inside the geofence', async () => {
    const checkIn = await request(app)
      .post('/api/attendance/check-in')
      .set(auth(tokens.managerSales))
      .send({ ...HQ, accuracy: 15, idempotencyKey: 'geo-in-1' });
    expect(checkIn.status).toBe(201);
    expect(checkIn.body.session.checkInInGeofence).toBe(true);

    const checkOut = await request(app)
      .post('/api/attendance/check-out')
      .set(auth(tokens.managerSales))
      .send({ ...HQ, accuracy: 15, idempotencyKey: 'geo-out-1' });
    expect(checkOut.status).toBe(200);
    expect(checkOut.body.session.status).toBe('checked_out');
  });

  it('rejects an office check-in from outside the geofence', async () => {
    const res = await request(app)
      .post('/api/attendance/check-in')
      .set(auth(tokens.empSales))
      .send({ ...FAR_AWAY, accuracy: 15, idempotencyKey: 'geo-out-of-fence-1' });
    expect(res.status).toBe(403);
    expect(res.body.error).toBe('outside_geofence');
  });

  it('rejects an office check-out from outside the geofence, leaving the session open', async () => {
    const checkIn = await request(app)
      .post('/api/attendance/check-in')
      .set(auth(tokens.empNight))
      .send({ ...HQ, accuracy: 15, idempotencyKey: 'geo-checkin-then-far' });
    expect(checkIn.status).toBe(201);

    const checkOut = await request(app)
      .post('/api/attendance/check-out')
      .set(auth(tokens.empNight))
      .send({ ...FAR_AWAY, accuracy: 15, idempotencyKey: 'geo-checkout-far' });
    expect(checkOut.status).toBe(403);
    expect(checkOut.body.error).toBe('outside_geofence');

    // Session should still be open (not checked out) since the attempt was rejected.
    const current = await request(app).get('/api/attendance/current').set(auth(tokens.empNight));
    expect(current.body.session.status).not.toBe('checked_out');
  });

  it('rejects office check-in when location permission is denied', async () => {
    const res = await request(app)
      .post('/api/attendance/check-in')
      .set(auth(tokens.empSales))
      .send({ permissionDenied: true, idempotencyKey: 'geo-perm-denied-1' });
    expect(res.status).toBe(403);
    expect(res.body.error).toBe('location_permission_denied');
    expect(res.body.message).toMatch(/location permission/i);
  });

  it('rejects office check-in when GPS accuracy is unacceptably poor', async () => {
    const res = await request(app)
      .post('/api/attendance/check-in')
      .set(auth(tokens.managerEng))
      .send({ ...HQ, accuracy: 500, idempotencyKey: 'geo-bad-accuracy-1' });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('location_inaccurate');
  });

  it('does not gate remote/hybrid policies on geofence at all', async () => {
    // emp2 (Sofia Ramirez) is on the 'remote' policy.
    const res = await request(app)
      .post('/api/attendance/check-in')
      .set(auth(tokens.emp2))
      .send({ ...FAR_AWAY, accuracy: 15, idempotencyKey: 'geo-remote-1' });
    expect(res.status).toBe(201);
  });
});

describe('role-based scoping of the live attendance board (/api/attendance/live)', () => {
  it("lets an Employee see only their own live attendance", async () => {
    // emp1 checks in (office/hybrid policy, valid location).
    await request(app)
      .post('/api/attendance/check-in')
      .set(auth(tokens.emp1))
      .send({ ...HQ, accuracy: 15, idempotencyKey: 'live-emp1-checkin' });

    const res = await request(app).get('/api/attendance/live').set(auth(tokens.emp1));
    expect(res.status).toBe(200);
    for (const e of res.body.employees) {
      expect(e.userId).toBe('usr-emp-1');
    }
  });

  it('lets a Manager see only their own department on the live board', async () => {
    const res = await request(app).get('/api/attendance/live').set(auth(tokens.managerEng));
    expect(res.status).toBe(200);
    for (const e of res.body.employees) {
      expect(e.department).toBe('Engineering');
    }
  });

  it('lets HR/Admin see organization-wide live attendance', async () => {
    const res = await request(app).get('/api/attendance/live').set(auth(tokens.hr));
    expect(res.status).toBe(200);
    // Should include the Engineering employee checked in above, proving HR
    // isn't restricted to a single department the way a Manager is.
    const departments = new Set(res.body.employees.map((e) => e.department));
    expect(departments.has('Engineering')).toBe(true);
  });

  it('lets HR/Admin further narrow the live board with ?department=', async () => {
    const res = await request(app).get('/api/attendance/live?department=Engineering').set(auth(tokens.admin));
    expect(res.status).toBe(200);
    for (const e of res.body.employees) {
      expect(e.department).toBe('Engineering');
    }
  });
});
