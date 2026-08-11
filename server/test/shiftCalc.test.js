import { describe, it, expect } from 'vitest';
import {
  computeLateness,
  computeEarlyDeparture,
  computeWorkingSeconds,
  computeOvertimeSeconds,
  detectSuspiciousDurations,
  resolveWorkDate,
} from '../src/shiftCalc.js';

const regularShift = { type: 'regular', start_time: '09:00', end_time: '17:30', grace_minutes: 15, overtime_after_hours: 9 };
const nightShift = { type: 'cross_midnight', start_time: '22:00', end_time: '06:00', grace_minutes: 15, overtime_after_hours: 9 };
const flexShift = { type: 'flexible', start_time: '10:00', end_time: '19:00', grace_minutes: 30, overtime_after_hours: 9 };

describe('computeLateness', () => {
  it('is not late within grace period', () => {
    const r = computeLateness('2026-08-06T09:10:00.000Z', regularShift);
    expect(r.isLate).toBe(false);
  });

  it('flags late arrival beyond grace period', () => {
    const r = computeLateness('2026-08-06T09:40:00.000Z', regularShift);
    expect(r.isLate).toBe(true);
    expect(r.lateMinutes).toBe(25); // 40 min late - 15 min grace
  });

  it('flexible shifts are never marked late', () => {
    const r = computeLateness('2026-08-06T14:00:00.000Z', flexShift);
    expect(r.isLate).toBe(false);
  });

  it('handles night shift check-in shortly after scheduled start', () => {
    const r = computeLateness('2026-08-06T22:30:00.000Z', nightShift);
    expect(r.isLate).toBe(true);
    expect(r.lateMinutes).toBe(15); // 30 min - 15 grace
  });

  it('does not misclassify an on-time night shift check-in as very late', () => {
    const r = computeLateness('2026-08-06T22:05:00.000Z', nightShift);
    expect(r.isLate).toBe(false);
  });
});

describe('computeWorkingSeconds / overtime', () => {
  it('subtracts break time from gross duration', () => {
    const seconds = computeWorkingSeconds('2026-08-06T09:00:00.000Z', '2026-08-06T17:30:00.000Z', 30 * 60);
    expect(seconds).toBe(8.5 * 3600 - 30 * 60); // 09:00-17:30 is 8.5h gross, minus 30m break
  });

  it('computes overtime beyond threshold', () => {
    const working = 10 * 3600; // 10h worked
    const ot = computeOvertimeSeconds(working, regularShift);
    expect(ot).toBe(1 * 3600); // threshold 9h
  });

  it('handles a full overnight shift crossing midnight', () => {
    const seconds = computeWorkingSeconds('2026-08-06T22:00:00.000Z', '2026-08-07T06:15:00.000Z', 15 * 60);
    expect(seconds).toBe(8 * 3600); // 8h15m gross - 15m break = 8h
  });
});

describe('computeEarlyDeparture', () => {
  it('flags leaving well before scheduled end', () => {
    const r = computeEarlyDeparture('2026-08-06T15:00:00.000Z', '2026-08-06T09:00:00.000Z', regularShift);
    expect(r.isEarly).toBe(true);
    expect(r.earlyMinutes).toBeGreaterThan(0);
  });

  it('does not flag departure at/after scheduled end', () => {
    const r = computeEarlyDeparture('2026-08-06T17:35:00.000Z', '2026-08-06T09:00:00.000Z', regularShift);
    expect(r.isEarly).toBe(false);
  });
});

describe('detectSuspiciousDurations', () => {
  it('flags implausibly long working sessions', () => {
    const flags = detectSuspiciousDurations({ workingSeconds: 20 * 3600, totalBreakSeconds: 0 });
    expect(flags).toContain('impossible_working_hours');
  });

  it('does not flag a normal 8h day', () => {
    const flags = detectSuspiciousDurations({ workingSeconds: 8 * 3600, totalBreakSeconds: 1800 });
    expect(flags).toHaveLength(0);
  });
});

describe('resolveWorkDate', () => {
  it('anchors a night-shift check-in to the day it started', () => {
    const wd = resolveWorkDate('2026-08-06T23:50:00.000Z', 'cross_midnight');
    expect(wd).toBe('2026-08-06');
  });
});
