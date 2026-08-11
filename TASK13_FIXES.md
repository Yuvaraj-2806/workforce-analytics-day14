# Task 13 — TL Review Fixes

This documents the corrections made in response to the TL's review of the
Smart Attendance (Check-In/Check-Out) feature.

## 1. Geofencing was recorded but never enforced
`evaluateGeofence()` computed `inGeofence` / `permissionDenied`, but the
result was only *stored* on the session — check-in and check-out succeeded
regardless of the outcome.

**Fix:** `server/src/attendanceService.js` now has `enforceGeofence()`,
called from both `checkIn()` and `checkOut()` for `office`-policy users. It
throws (blocking the request) when:
- location permission was denied,
- GPS accuracy is worse than `MAX_ACCEPTABLE_ACCURACY_METERS` (100m, see
  `server/src/geofence.js`), or
- the resolved coordinates fall outside every active geofence.

Each rejection writes an audit-log entry (`attendance.check_in_rejected` /
`attendance.check_out_rejected`) and is also counted toward the existing
repeated-failure suspicious-activity tracker in `routes/attendance.js`.
`remote` / `hybrid` policies are never location-gated.

## 2. `/api/attendance/live` had no role-based scoping
Managers were filtered to their department, but Employees received the
exact same unfiltered query — any authenticated Employee could see every
employee's live status, not just their own.

**Fix:** `routes/attendance.js` `/live` now scopes by role:
- **Employee** → their own record only.
- **Manager** → their own department only.
- **HR / Admin** → organization-wide, optionally narrowed with
  `?department=`.

(The WebSocket broadcast in `ws.js` already had equivalent RBAC scoping —
this fix just brings the REST snapshot endpoint in line with it.)

## 3. Frontend error messages
No frontend code changes were needed: `CheckInOut.tsx` already surfaces
`err.message` from the API in a visible error banner
(`role="alert"` for errors). The new backend rejections now produce clear,
specific messages ("You must be within your office location...", "Location
permission is required...", "Your location accuracy (±Xm) is too low...")
which render automatically. Added tests confirming this in
`CheckInOut.test.tsx`.

## Tests added/updated
- `server/test/geofence.security.test.js` **(new)** — inside-geofence
  approval, outside-geofence rejection (check-in and check-out), permission
  denial, poor-accuracy rejection, remote-policy bypass, and full `/live`
  RBAC scoping for Employee/Manager/HR/Admin.
- `server/test/geofence.test.js` — accuracy-threshold unit tests.
- `server/test/attendance.flows.test.js`, `server/test/attendance.api.test.js`
  — updated scenarios that previously used `permissionDenied: true` for
  *office*-policy users (which only "passed" because enforcement was
  missing) to use valid in-geofence coordinates, or repurposed to explicitly
  assert the new rejection.
- `src/pages/attendance/CheckInOut.test.tsx` — new tests asserting the error
  banner shows the specific rejection message for outside-geofence and
  permission-denied responses.

**Result:** 68/68 backend tests passing, 71/71 frontend tests passing.
