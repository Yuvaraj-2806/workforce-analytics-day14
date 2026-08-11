# Task 12 — Employee Check-In / Check-Out Feature

## What was built

A full self-service **Check-In / Check-Out** feature was added to the existing
Workforce Analytics application, on top of the Task 9 chart-wrapper codebase.

### New capability
- **New page:** `Check-In / Check-Out` — available to Admin, HR, and Manager
  accounts (routes: `/admin/check-in-out`, `/hr/check-in-out`,
  `/manager/check-in-out`), linked in the sidebar for each role.
- Records: **employee name, date, check-in time, check-out time, working
  hours, and attendance status** for every check-in/check-out action.
- **Prevents duplicate check-ins** — a second check-in attempt on the same
  day is blocked with a clear error message.
- **Prevents check-out before check-in** — the Check Out button is disabled
  and a direct attempt returns a clear error message.
- **Prevents duplicate check-outs** — checking out twice in the same day is
  blocked with a clear error message.
- **Automatic status detection:**
  - Checking in after 9:30 AM → marked **Late**
  - Working fewer than 4 hours before check-out → marked **Half Day**
  - Otherwise → **Present**
- **Automatic working-hours calculation**, formatted as `Xh Ym`, shown on the
  page and saved on the attendance record.
- **Clear success/error messaging** via an inline banner (green for success,
  red for errors) with specific, actionable text — never a generic failure.
- **Data is saved correctly:** attendance records are held in shared app
  state (`PlatformContext`) and persisted to `localStorage`, so check-ins
  survive a page refresh and immediately show up on the HR and Manager
  attendance reports.
- **Fully responsive:** the page reflows from a two-column layout (status +
  actions) to a single stacked column below 900px, with additional mobile
  refinements below 640px (tested down to ~360px width).
- **Permission-based visibility for reporting:**
  - **HR** sees attendance for **all departments**, with department and
    status filters (`/hr/attendance`).
  - **Manager** sees attendance for **their own department only**
    (previously hardcoded to "Engineering" — now correctly scoped to the
    logged-in manager's actual department).
  - Both reporting pages now also display the new **Working Hours** column
    and correctly show `Half Day` status styling.

### Files changed/added
- `src/types/index.ts` — added `workingHours` to `AttendanceRecord`, added
  `AttendanceActionResult` type.
- `src/contexts/PlatformContext.tsx` — attendance is now stateful and
  persisted; added `checkInEmployee`, `checkOutEmployee`,
  `getTodayAttendance`.
- `src/pages/attendance/CheckInOut.tsx` — new self-service page.
- `src/styles/checkinout.module.css` — new responsive stylesheet.
- `src/config/permissions.ts` — new nav entries for all three roles.
- `src/App.tsx` — new routes.
- `src/pages/hr/HRAttendance.tsx`, `src/pages/manager/ManagerAttendance.tsx`
  — added Working Hours column, Half Day styling; Manager page now scoped to
  the logged-in manager's department.

### A note on "Employee" identity
This application currently only has Admin / HR / Manager logins (no
dedicated Employee role exists in the codebase). Each logged-in Admin, HR,
or Manager account is treated as an employee checking in for themselves —
this is the same pattern the rest of the app already uses (e.g. the Manager
dashboard shows "my team", "my department"). If a true Employee login is
added later, the same `checkInEmployee` / `checkOutEmployee` context
functions can be reused as-is — just pass the employee's own ID.

## Testing performed

- `tsc -b` — no type errors.
- `vite build` — production build succeeds.
- **72/72 automated tests pass** (60 pre-existing + 12 new), including:
  - `src/contexts/PlatformContext.test.tsx` (7 tests) — exercises the core
    business logic directly:
    - successful check-in
    - duplicate check-in blocked
    - check-out before check-in blocked
    - successful check-out with working-hours calculation
    - duplicate check-out blocked
    - `getTodayAttendance` reflects live state correctly
    - actions for one employee don't affect another employee's record
  - `src/pages/attendance/CheckInOut.test.tsx` (5 tests) — exercises the UI
    end-to-end (real providers, real DOM):
    - initial "Not Checked In" state renders correctly
    - check-in shows a success banner and disables the button
    - duplicate check-in is prevented at the UI level
    - check-out is disabled and shows the correct guidance before check-in
    - check-out after check-in succeeds and disables the button

### Manual scenario checklist
| Scenario | Result |
|---|---|
| Check in for the first time today | ✅ Success banner, status set (Present/Late) |
| Check in again same day | ✅ Blocked, "already checked in" error |
| Check out without checking in | ✅ Button disabled + blocked, clear error |
| Check out after checking in | ✅ Success banner, working hours calculated |
| Check out again same day | ✅ Blocked, "already checked out" error |
| Refresh the page after checking in | ✅ State persists (localStorage) |
| HR views attendance | ✅ Sees all departments + new check-in appears |
| Manager views attendance | ✅ Sees only their own department |
| Resize to mobile width | ✅ Layout stacks, all controls remain usable |

## 5-minute demo script

**0:00–0:30 — Context**
"This is the Workforce Analytics app. Today I'm adding a Check-In /
Check-Out feature so employees can record their own attendance, and so HR
and Managers can see it reflected in their existing attendance reports."

**0:30–1:30 — Happy path check-in**
1. Log in as Manager (David Kim, Engineering).
2. Open **Check-In / Check-Out** from the sidebar.
3. Point out the live clock and "Not Checked In" status.
4. Click **Check In** → show the green success banner, the check-in
   timestamp, and the status pill (Present or Late depending on time).

**1:30–2:30 — Guardrails (error handling)**
1. Click **Check In** again (button is disabled) — explain duplicate
   check-ins are blocked at both the UI and logic layer.
2. Show the **Check Out** button was disabled until check-in happened —
   this proves check-out-before-check-in is prevented.
3. Click **Check Out** → green success banner, working hours shown
   (e.g. "0h 2m" in a live demo, or explain it'd normally be ~8h).
4. Click **Check Out** again (disabled) — duplicate check-out blocked.

**2:30–3:30 — Data flows into reporting, with permissions**
1. Navigate to **Team Attendance** (Manager) → show the new row for today
   with check-in/out time, working hours, and status — scoped to
   Engineering only.
2. Log out, log in as HR (Marcus Brody).
3. Open **Attendance** (HR) → show the same record appears here too, but HR
   can see and filter **all departments**, proving the permission-based
   visibility requirement.

**3:30–4:15 — Responsiveness**
1. Open dev tools, toggle device toolbar, resize to a phone width.
2. Show the Check-In/Check-Out page reflows to a single column and stays
   fully usable; do the same briefly for the attendance table (horizontal
   scroll on small screens).

**4:15–5:00 — Testing & wrap-up**
1. Run `npm test` in the terminal → show 72/72 tests passing, calling out
   the new attendance test files.
2. Recap: recording, validation (duplicate/out-of-order prevention),
   messaging, persistence, responsiveness, and role-based visibility are
   all covered.
