import { describe, it, expect, beforeEach } from 'vitest';
import '@testing-library/jest-dom';
import { render, act } from '@testing-library/react';
import { PlatformProvider, usePlatform } from './PlatformContext';
import type { AttendanceActionResult } from '../types';

// A tiny harness that exposes the context's check-in/check-out functions to
// the test via a ref-like captured object, so we can call them imperatively
// and assert on their return values (success/error messages) directly.
let ctx: {
  checkInEmployee: ReturnType<typeof usePlatform>['checkInEmployee'];
  checkOutEmployee: ReturnType<typeof usePlatform>['checkOutEmployee'];
  getTodayAttendance: ReturnType<typeof usePlatform>['getTodayAttendance'];
} | null = null;

function Harness() {
  const { checkInEmployee, checkOutEmployee, getTodayAttendance } = usePlatform();
  ctx = { checkInEmployee, checkOutEmployee, getTodayAttendance };
  return null;
}

function setup() {
  ctx = null;
  render(
    <PlatformProvider>
      <Harness />
    </PlatformProvider>
  );
}

beforeEach(() => {
  localStorage.clear();
  setup();
});

describe('PlatformContext — Employee Check-In / Check-Out logic', () => {
  it('checks in successfully for a new employee on a fresh day', () => {
    let result: AttendanceActionResult;
    act(() => {
      result = ctx!.checkInEmployee('EMP-TEST-1', 'Alice Johnson', 'Engineering');
    });
    expect(result!.success).toBe(true);
    expect(result!.message).toMatch(/Checked in successfully/i);
    expect(result!.record?.checkIn).toBeTruthy();
    expect(['Present', 'Late']).toContain(result!.record?.status);
  });

  it('prevents a duplicate check-in for the same employee on the same day', () => {
    act(() => { ctx!.checkInEmployee('EMP-TEST-2', 'Bob Lee', 'Sales'); });

    let second: AttendanceActionResult;
    act(() => {
      second = ctx!.checkInEmployee('EMP-TEST-2', 'Bob Lee', 'Sales');
    });

    expect(second!.success).toBe(false);
    expect(second!.message).toMatch(/already checked in/i);
  });

  it('blocks check-out when the employee has not checked in yet', () => {
    let result: AttendanceActionResult;
    act(() => {
      result = ctx!.checkOutEmployee('EMP-TEST-3');
    });
    expect(result!.success).toBe(false);
    expect(result!.message).toMatch(/must check in before/i);
  });

  it('allows check-out after check-in and computes working hours', () => {
    act(() => { ctx!.checkInEmployee('EMP-TEST-4', 'Chloe Davis', 'Finance'); });

    let result: AttendanceActionResult;
    act(() => {
      result = ctx!.checkOutEmployee('EMP-TEST-4');
    });

    expect(result!.success).toBe(true);
    expect(result!.message).toMatch(/Checked out successfully/i);
    expect(result!.record?.checkOut).toBeTruthy();
    expect(result!.record?.workingHours).toMatch(/^\d+h \d+m$/);
  });

  it('prevents a duplicate check-out for the same employee on the same day', () => {
    act(() => { ctx!.checkInEmployee('EMP-TEST-5', 'Noah Smith', 'Marketing'); });
    act(() => { ctx!.checkOutEmployee('EMP-TEST-5'); });

    let second: AttendanceActionResult;
    act(() => {
      second = ctx!.checkOutEmployee('EMP-TEST-5');
    });

    expect(second!.success).toBe(false);
    expect(second!.message).toMatch(/already checked out/i);
  });

  it('getTodayAttendance reflects the live record after check-in/out', () => {
    act(() => { ctx!.checkInEmployee('EMP-TEST-6', 'Mia Wilson', 'HR'); });
    let record = ctx!.getTodayAttendance('EMP-TEST-6');
    expect(record?.checkIn).toBeTruthy();
    expect(record?.checkOut).toBeUndefined();

    act(() => { ctx!.checkOutEmployee('EMP-TEST-6'); });
    record = ctx!.getTodayAttendance('EMP-TEST-6');
    expect(record?.checkOut).toBeTruthy();
    expect(record?.workingHours).toBeTruthy();
  });

  it('does not create or affect records for a different employee', () => {
    act(() => { ctx!.checkInEmployee('EMP-TEST-7', 'David Kim', 'Engineering'); });
    const otherRecord = ctx!.getTodayAttendance('EMP-TEST-8');
    expect(otherRecord).toBeUndefined();
  });
});
