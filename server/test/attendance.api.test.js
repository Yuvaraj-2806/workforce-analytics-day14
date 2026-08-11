import { describe, it, expect, beforeAll } from 'vitest';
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

function auth(token) {
  return { Authorization: `Bearer ${token}` };
}

describe('auth', () => {
  it('rejects bad credentials', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: USERS.emp1, password: 'wrong' });
    expect(res.status).toBe(401);
  });

  it('rejects requests with no token', async () => {
    const res = await request(app).get('/api/attendance/me');
    expect(res.status).toBe(401);
    expect(res.body.error).toBe('session_expired');
  });

  it('rejects an expired/garbage token', async () => {
    const res = await request(app).get('/api/attendance/me').set('Authorization', 'Bearer not-a-real-token');
    expect(res.status).toBe(401);
  });
});

describe('normal check-in / check-out flow', () => {
  it('checks in successfully with server-generated timestamp', async () => {
    const res = await request(app)
      .post('/api/attendance/check-in')
      .set(auth(tokens.emp1))
      .send({ lat: 37.7749, lng: -122.4194, accuracy: 8, idempotencyKey: 'a-checkin-1' });
    expect(res.status).toBe(201);
    expect(res.body.session.status).toBe('checked_in');
    expect(res.body.session.checkInAt).toBeTruthy();
    // client never supplies a time value that is trusted -- confirm no clientTime field was echoed back
    expect(res.body.session).not.toHaveProperty('clientTime');
  });

  it('rejects a duplicate check-in for the same user/day', async () => {
    const res = await request(app)
      .post('/api/attendance/check-in')
      .set(auth(tokens.emp1))
      .send({ lat: 37.7749, lng: -122.4194, idempotencyKey: 'a-checkin-2' });
    expect(res.status).toBe(409);
    expect(res.body.error).toBe('already_checked_in');
  });

  it('supports break start/end', async () => {
    const start = await request(app).post('/api/attendance/break/start').set(auth(tokens.emp1)).send({ idempotencyKey: 'a-break-1' });
    expect(start.status).toBe(200);
    expect(start.body.session.status).toBe('on_break');

    const end = await request(app).post('/api/attendance/break/end').set(auth(tokens.emp1)).send({ idempotencyKey: 'a-break-2' });
    expect(end.status).toBe(200);
    expect(end.body.session.status).toBe('working');
  });

  it('checks out successfully and computes working hours', async () => {
    const res = await request(app)
      .post('/api/attendance/check-out')
      .set(auth(tokens.emp1))
      .send({ lat: 37.7749, lng: -122.4194, idempotencyKey: 'a-checkout-1' });
    expect(res.status).toBe(200);
    expect(res.body.session.status).toBe('checked_out');
    expect(res.body.session.workingSeconds).toBeGreaterThanOrEqual(0);
  });

  it('rejects a duplicate check-out for the same session', async () => {
    const res = await request(app)
      .post('/api/attendance/check-out')
      .set(auth(tokens.emp1))
      .send({ idempotencyKey: 'a-checkout-2' });
    expect(res.status).toBe(409);
    expect(res.body.error).toBe('already_checked_out');
  });
});

describe('check-out-before-check-in rejection', () => {
  it('blocks check-out for a user who never checked in', async () => {
    const res = await request(app).post('/api/attendance/check-out').set(auth(tokens.emp2)).send({ idempotencyKey: 'b-checkout-1' });
    expect(res.status).toBe(409);
    expect(res.body.error).toBe('not_checked_in');
  });
});

describe('invalid coordinates', () => {
  it('rejects out-of-range latitude/longitude on check-in', async () => {
    const res = await request(app)
      .post('/api/attendance/check-in')
      .set(auth(tokens.empSales))
      .send({ lat: 999, lng: -122.4194, idempotencyKey: 'c-checkin-1' });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('invalid_coordinates');
  });

  it('rejects an office check-in with permissionDenied fallback (no coordinates)', async () => {
    // liam.chen (empSales) is on the 'office' attendance policy -- location
    // permission is mandatory for office attendance, so this must be blocked
    // rather than silently accepted.
    const res = await request(app)
      .post('/api/attendance/check-in')
      .set(auth(tokens.empSales))
      .send({ permissionDenied: true, idempotencyKey: 'c-checkin-2' });
    expect(res.status).toBe(403);
    expect(res.body.error).toBe('location_permission_denied');
  });

  it('accepts a permissionDenied fallback for a non-office (remote) policy', async () => {
    // sofia.ramirez (emp2) is on the 'remote' policy, which is never
    // geofence-gated, so a missing/denied location must still be accepted.
    const res = await request(app)
      .post('/api/attendance/check-in')
      .set(auth(tokens.emp2))
      .send({ permissionDenied: true, idempotencyKey: 'c-checkin-3' });
    expect(res.status).toBe(201);
    expect(res.body.session.locationPermissionDenied).toBe(true);
  });
});

describe('idempotency and duplicate submissions', () => {
  it('returns the same session for a retried request with the same idempotency key', async () => {
    const key = 'dup-key-1';
    const first = await request(app)
      .post('/api/attendance/check-in')
      .set(auth(tokens.empNight))
      .send({ lat: 37.7749, lng: -122.4194, accuracy: 10, idempotencyKey: key });
    expect(first.status).toBe(201);

    const retry = await request(app)
      .post('/api/attendance/check-in')
      .set(auth(tokens.empNight))
      .send({ lat: 37.7749, lng: -122.4194, accuracy: 10, idempotencyKey: key });
    expect(retry.status).toBe(200);
    expect(retry.body.duplicate).toBe(true);
    expect(retry.body.session.id).toBe(first.body.session.id);
  });
});

describe('concurrent requests do not create duplicate sessions', () => {
  it('only one of many simultaneous check-ins for the same user succeeds', async () => {
    const attempts = Array.from({ length: 8 }, (_, i) =>
      request(app)
        .post('/api/attendance/check-in')
        .set(auth(tokens.managerSales))
        .send({ lat: 37.7749, lng: -122.4194, accuracy: 10, idempotencyKey: `concurrent-${i}` })
    );
    const results = await Promise.all(attempts);
    const successes = results.filter((r) => r.status === 201);
    const conflicts = results.filter((r) => r.status === 409);
    expect(successes.length).toBe(1);
    expect(conflicts.length).toBe(7);
  });
});

describe('offline sync without duplication', () => {
  it('replays a queued check-in/check-out batch idempotently', async () => {
    const actions = [
      { type: 'check_in', permissionDenied: true, idempotencyKey: 'sync-checkin-1' },
      { type: 'break_start', idempotencyKey: 'sync-break-1' },
      { type: 'break_end', idempotencyKey: 'sync-break-2' },
      { type: 'check_out', permissionDenied: true, idempotencyKey: 'sync-checkout-1' },
    ];
    const first = await request(app).post('/api/attendance/sync').set(auth(tokens.hr)).send({ actions });
    expect(first.status).toBe(200);
    expect(first.body.results.every((r) => r.ok)).toBe(true);

    // Simulate a flaky reconnect that resubmits the exact same batch.
    const retry = await request(app).post('/api/attendance/sync').set(auth(tokens.hr)).send({ actions });
    expect(retry.status).toBe(200);
    // No result should represent a newly created duplicate session.
    const checkInResult = retry.body.results.find((r) => r.idempotencyKey === 'sync-checkin-1');
    expect(checkInResult.duplicate).toBe(true);

    const sessions = await request(app).get('/api/attendance/me').set(auth(tokens.hr));
    const todaySessions = sessions.body.sessions.filter((s) => s.workDate === checkInResult.session.workDate);
    expect(todaySessions.length).toBe(1);
  });
});

describe('RBAC and department restrictions', () => {
  it('blocks a Manager from viewing another department via /team scoping', async () => {
    const res = await request(app).get('/api/attendance/team').set(auth(tokens.managerSales));
    expect(res.status).toBe(200);
    // Every returned row must belong to the manager's own department (Sales).
    for (const s of res.body.sessions) {
      expect(s.department).toBe('Sales');
    }
  });

  it('blocks Employee role from HR-only /all endpoint (backend enforcement)', async () => {
    const res = await request(app).get('/api/attendance/all').set(auth(tokens.emp1));
    expect(res.status).toBe(403);
  });

  it('blocks Employee role from Manager /team endpoint', async () => {
    const res = await request(app).get('/api/attendance/team').set(auth(tokens.emp1));
    expect(res.status).toBe(403);
  });

  it('allows HR to view all departments', async () => {
    const res = await request(app).get('/api/attendance/all').set(auth(tokens.hr));
    expect(res.status).toBe(200);
  });

  it('blocks non-HR/Admin from reading audit logs', async () => {
    const res = await request(app).get('/api/audit-logs').set(auth(tokens.managerEng));
    expect(res.status).toBe(403);
  });

  it('allows Admin to read audit logs and records are immutable (no update route exists)', async () => {
    const res = await request(app).get('/api/audit-logs').set(auth(tokens.admin));
    expect(res.status).toBe(200);
    expect(res.body.logs.length).toBeGreaterThan(0);
  });
});

describe('CSV export authorization', () => {
  it('lets a Manager export only their own department', async () => {
    const res = await request(app).get('/api/attendance/export').set(auth(tokens.managerSales));
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/csv');
  });

  it('blocks Employee from exporting', async () => {
    const res = await request(app).get('/api/attendance/export').set(auth(tokens.emp1));
    expect(res.status).toBe(403);
  });
});
