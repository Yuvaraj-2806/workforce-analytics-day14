# Task 13 — Smart Attendance, Check-In and Check-Out System

## Summary

Task 13 adds a real, server-backed Smart Attendance system to the existing
Workforce Analytics application. It does **not** create a separate app: the
new backend lives in `server/` inside this same repository, and the new
frontend pages are added alongside the existing Task 9–12 pages, sharing the
same login, layout, sidebar, and theme.

Because the requirements explicitly call for things that cannot exist in a
browser alone — a trusted server clock, database transactions, real
backend-enforced RBAC, and live server push — this task adds an actual
backend (Express + SQLite + WebSocket), not a simulation. The Task 12
localStorage-based check-in feature has been replaced by real API calls to
this backend; nothing about the rest of the app (Dashboard, Employees,
Leave, Performance, etc.) was touched.

## Architecture

```
task9-chart-wrapper/
├── src/                        Existing React/Vite frontend (unchanged
│                                pages/layout/auth reused as-is)
│   ├── services/attendanceApi.ts   Client for the new backend + offline queue
│   ├── hooks/useAttendanceSocket.ts Real-time WebSocket subscription
│   └── pages/attendance/
│       ├── CheckInOut.tsx          Check-in/break/resume/check-out (rewritten)
│       ├── Corrections.tsx         Employee self-service correction requests
│       ├── Approvals.tsx           Manager/HR approve/reject workflow
│       └── AttendanceInsights.tsx  Live board + charts + filters + CSV export
│
└── server/                     NEW: Task 13 backend, same repo
    ├── src/
    │   ├── db.js                SQLite schema (attendance_sessions,
    │   │                        attendance_events, correction_requests,
    │   │                        audit_logs, users, shift_configs, geofences…)
    │   ├── seed.js               Demo users/shifts/geofence
    │   ├── shiftCalc.js          Lateness / overtime / working-hours / cross-midnight
    │   ├── geofence.js           Haversine distance + geofence evaluation
    │   ├── attendanceService.js  Transactional check-in/break/resume/check-out
    │   ├── auth.js               JWT issuing + RBAC middleware
    │   ├── ws.js                 WebSocket hub (real-time status + notifications)
    │   ├── audit.js              Append-only audit log writer
    │   ├── app.js / index.js     Express app + HTTP/WS server
    │   └── routes/                auth, attendance, corrections, misc (audit/config/notifications)
    └── test/                     Vitest + Supertest test suite (51 tests)
```

### Why a real backend

| Requirement | Why it needs a server |
|---|---|
| "Use server-generated date/time; never trust browser time" | Only a server clock can't be spoofed by the client |
| "Prevent duplicate records using idempotency keys and DB transactions" | Needs an actual transactional database with unique constraints |
| "Backend authorization", "blocked by frontend **and backend**" | RBAC has to be enforced somewhere the client can't bypass |
| "Real-time employee status using WebSocket" | Needs a live server process pushing events |
| "Immutable audit logs" | Append-only guarantee only means something server-side |

## Data model (SQLite)

- `users` — id, name, email, password hash, role (Admin/HR/Manager/Employee), department, manager
- `shift_configs` — regular / flexible / night (cross-midnight) shift definitions, grace period, overtime threshold
- `user_shift_assignments` — which shift + attendance policy (office/remote/hybrid) each user has
- `geofences` — configurable office location(s) + radius
- `attendance_sessions` — one row per user per work-date; `UNIQUE(user_id, work_date)` and `UNIQUE(idempotency_key)` make duplicate/overlapping sessions and duplicate retried requests **impossible at the database level**
- `attendance_events` — append-only check_in/break_start/break_end/check_out event log per session
- `correction_requests` — employee-submitted corrections + manager/HR decision + comment
- `audit_logs` — append-only; every attendance action, correction, and approval decision is recorded here; there is intentionally no update/delete route for this table
- `notifications` — late arrival / overtime / early departure / correction-decision notifications, also pushed live via WebSocket

## API summary

All routes except `/api/auth/login` and `/api/health` require `Authorization: Bearer <jwt>`.

| Method & Path | Access | Purpose |
|---|---|---|
| `POST /api/auth/login` | Public | Returns a JWT + user profile |
| `POST /api/attendance/check-in` | Any authenticated user | Server-timestamped check-in; geofence + idempotency key |
| `POST /api/attendance/break/start` / `/break/end` | Self | Break / resume |
| `POST /api/attendance/check-out` | Self | Check-out; computes working hours, overtime, early departure |
| `POST /api/attendance/sync` | Self | Replays a batch of queued offline actions idempotently |
| `GET /api/attendance/me` / `/current` | Self | Own attendance history / current open session |
| `GET /api/attendance/team` | Manager (own dept only), Admin | Department-scoped team attendance, paginated/filterable |
| `GET /api/attendance/all` | HR, Admin | Org-wide attendance, paginated/filterable |
| `GET /api/attendance/live` | Any (RBAC-scoped) | Snapshot for the real-time status board |
| `GET /api/attendance/summary` | Any (RBAC-scoped) | Daily/weekly/monthly aggregates for charts |
| `GET /api/attendance/export` | Manager/HR/Admin | CSV export, scoped to the caller's authorization |
| `POST /api/corrections` | Any | Submit a correction request |
| `GET /api/corrections` | Any (RBAC-scoped) | List own / team / all correction requests |
| `POST /api/corrections/:id/decision` | Manager (own dept)/HR/Admin | Approve/reject with comment |
| `GET /api/audit-logs` | HR, Admin | Immutable audit trail, paginated |
| `GET /api/config/shifts`, `/config/geofences` | Any | Reference data |
| `GET /api/notifications` | Self | Own notifications |
| `GET /ws?token=<jwt>` | Any | WebSocket: live status changes + notifications, scoped the same way as the REST endpoints |

Full request/response bodies are documented via the route handlers in
`server/src/routes/*.js`, which are short and directly readable; a formal
OpenAPI spec was not generated for this submission (see Known Limitations).

## Attendance flow implemented

`Not Checked In → Checked In → On Break → Working → Checked Out`

- **Loading / empty**: handled in each page (`Loading…`, "No pending
  requests", "No one is currently checked in").
- **Offline**: `attendanceApi.ts` catches network failures on check-in/break/
  check-out, queues the action locally (with a stable idempotency key) in
  `localStorage`, and shows an offline banner; queued actions are replayed via
  `POST /api/attendance/sync` automatically on the browser's `online` event.
- **Timeout**: `fetch` failures are treated the same as offline (queued),
  since from the client's perspective a timeout and a dropped connection look
  the same.
- **Validation**: invalid coordinates, missing reason on a correction request,
  etc. return a 400 with a specific message.
- **Permission-denied**: if `navigator.geolocation` fails or is denied, the
  client sends `permissionDenied: true` and the server records the session
  without geofence verification instead of blocking the check-in.
- **Session-expired**: JWTs expire after 8h; any request with an expired/
  invalid token gets a `401 { error: "session_expired" }`, and the existing
  `expireSession()` flow in `AuthContext` can redirect to `/session-expired`.
- **Server-error**: a catch-all Express error handler returns a consistent
  `{ error: "server_error" }` shape instead of leaking a stack trace.

## What's fully implemented vs. simplified

**Fully implemented and tested:**
1. Check-in/break/resume/check-out ✅
2. Server-generated timestamps only (client time never trusted) ✅
3. Duplicate check-in / multiple active sessions / check-out-before-check-in prevention ✅ (DB-level + service-level)
4. Regular, flexible, and night/cross-midnight shifts ✅
5. Working hours, break duration, overtime, late arrival, early departure ✅
6. Office / remote / hybrid attendance policies ✅ (policy stored per user; geofencing applied only for `office`)
7. Configurable geofencing with permission-denied fallback ✅
8. Location accuracy + source stored; raw lat/lng never persisted ✅
9. Offline attendance requests + safe sync after reconnection ✅
10. Idempotency keys + DB transactions preventing duplicates ✅
11. Correction requests ✅
12. Manager/HR approval/rejection workflow with comments ✅
13. RBAC + department restrictions + backend authorization ✅ (verified by tests hitting the API directly, not just hidden in the UI)
14. Employee/Manager/HR/Admin scoped visibility ✅
15. Real-time status via WebSocket ✅
16. Daily/weekly/monthly dashboards ✅
17. Filters, search, pagination, charts, authorized CSV export ✅
18. Notifications (late arrival, overtime, early departure, correction decisions) ✅ — in-app via WebSocket + a `notifications` table; no email/push integration
19. Immutable audit logs ✅ (append-only table, no update/delete route exists)
20. Suspicious activity detection ✅, but **heuristic-only**: impossibly long sessions (>16h), excessive breaks (>8h), and repeated failed check-in/out attempts (5+ in 10 minutes) are flagged and audited. There is no ML/anomaly-detection model — see Known Limitations.

**Simplified / partial (see Known Limitations):**
- Frontend login still uses the existing 3-role demo login (Admin/HR/Manager); it now also fetches a real backend JWT behind the scenes. The backend itself has a 4th role (`Employee`) and a full RBAC test suite exercising it, but there's no frontend login screen for a stand-alone Employee account — every demo account (Admin/HR/Manager) is treated as an "employee" for their own check-in, matching the pattern already established in Task 12.
- Only one office geofence is seeded; the config is fully data-driven (`geofences` table) but there's no admin UI to add/edit fences — that would be done directly against the API or DB for this submission.
- End-to-end tests are implemented as Supertest-driven flow tests hitting the real Express app (auth → check-in → break → correction → approval, etc.), not a browser-driven tool like Playwright/Cypress.

## Test report

**Backend (`server/`): 51/51 passing** — `cd server && npm test`
- `test/shiftCalc.test.js` (13) — lateness, overtime, cross-midnight working hours, suspicious duration detection
- `test/geofence.test.js` (8) — coordinate validation, distance, permission-denied
- `test/attendance.api.test.js` (22) — normal flow, duplicate check-in, check-out-before-check-in, invalid coordinates, idempotency, **8 concurrent check-in requests → exactly 1 succeeds**, offline sync without duplication, RBAC/department scoping, CSV export authorization
- `test/attendance.flows.test.js` (8) — late arrival + overtime calculation, full overnight shift, correction request + manager approve/reject, cross-department approval blocked, timezone independence, expired JWT, daily/weekly/monthly summaries

Backend coverage (`npm run test -- --coverage`): **86.45% statements / 66.41% branches / 92.5% functions** (see `server/coverage/` after running).

**Frontend (`task9-chart-wrapper/`): 69/69 passing** (includes all pre-existing Task 9–12 tests plus the rewritten `CheckInOut.test.tsx`) — `npm test -- --run`

Combined: **120/120 tests passing.**

```
npm run lint        # 0 errors (43 pre-existing warnings, unrelated to Task 13)
npm run typecheck    # clean
npm run build        # succeeds
npm test -- --run    # 69 passed
npm test -- --coverage
cd server && npm install && npm test   # 51 passed
```

## Running it locally

```bash
# Backend (Terminal 1)
cd server
npm install
npm run dev            # http://localhost:4000, ws://localhost:4000/ws

# Frontend (Terminal 2)
cd ..
npm install
npm run dev             # Vite dev server; talks to http://localhost:4000 by default
```

Demo backend accounts (password `password123` for all): `admin@enterprise.com`,
`marcus.hr@enterprise.com` (HR), `david.kim@enterprise.com` (Manager,
Engineering), `priya.nair@enterprise.com` (Manager, Sales), plus
`alex.turner@enterprise.com`, `sofia.ramirez@enterprise.com`,
`liam.chen@enterprise.com`, `nadia.popov@enterprise.com` (Employees, used
directly in the backend test suite to exercise RBAC/department scoping).
The frontend's existing Admin/HR/Manager demo login automatically obtains a
matching backend JWT.

## Known limitations

1. **No production secret management** — `JWT_SECRET` defaults to a fixed
   dev string if the environment variable isn't set. Fine for this
   submission; must be set via a real secret manager before any real
   deployment.
2. **SQLite, not a clustered/production database.** Chosen for a
   self-contained, dependency-free submission. The transactional/idempotency
   design (`UNIQUE` constraints + `db.transaction()`) translates directly to
   Postgres/MySQL if the app needs to scale beyond a single-node deployment.
3. **Suspicious-activity detection is rule-based**, not a trained anomaly
   model: implausible durations, excessive breaks, and repeated failed
   attempts are flagged. Unexpected-location detection is implicit (a
   check-in outside all geofences is recorded as `checkInInGeofence: false`
   and visible in reporting) rather than actively alerted on.
4. **No email/SMS/push notifications** — notifications are in-app only
   (WebSocket + a `notifications` table), per the "real-time" requirement;
   wiring an email/SMS provider was out of scope for this pass.
5. **One end-to-end path, not a full browser E2E suite.** The "demonstration"
   scenarios (duplicate check-in rejection, overnight shift, offline sync,
   correction approval, unauthorized access blocked, etc.) are all covered as
   Supertest integration tests against the real running Express app, which
   exercises the full stack except an actual browser. A Playwright/Cypress
   suite driving the real UI was not added in this pass.
6. **Single admin-configured geofence**, no UI to manage multiple office
   locations — the `geofences` table supports it, but there's no admin
   screen for it yet.
7. **Employee role has no dedicated frontend login** — see "Simplified /
   partial" above. This mirrors the existing Task 12 pattern rather than
   introducing a fourth login role into the UI.
8. **Chart/bundle size**: the production `vite build` emits one ~930KB JS
   chunk (pre-existing from Task 9–12, not introduced by Task 13); code
   splitting was flagged by the build but not addressed here.

## Individual contributions

This submission (Task 13 backend + frontend integration) was implemented as
a single pass by the assigned engineer, building directly on the Task 9–12
codebase. See `TASK12_SUBMISSION.md` for the prior task's contribution notes.
