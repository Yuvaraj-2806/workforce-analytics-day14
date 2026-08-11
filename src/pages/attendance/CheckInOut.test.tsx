import { useEffect } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import '@testing-library/jest-dom';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { AuthProvider, useAuth } from '../../contexts/AuthContext';
import CheckInOut from './CheckInOut';
import { ApiError } from '../../services/attendanceApi';

vi.mock('../../services/attendanceApi', async () => {
  const actual = await vi.importActual<any>('../../services/attendanceApi');
  return {
    ...actual,
    login: vi.fn().mockResolvedValue({ token: 'fake-token', user: { id: 'usr-mgr', role: 'Manager' } }),
    getCurrentSession: vi.fn().mockResolvedValue({ session: null }),
    getCurrentLocation: vi.fn().mockResolvedValue({ permissionDenied: true }),
    checkIn: vi.fn().mockResolvedValue({
      queued: false,
      session: {
        id: 's1', userId: 'usr-mgr', workDate: '2026-08-06', status: 'checked_in',
        checkInAt: new Date().toISOString(), checkOutAt: null, totalBreakSeconds: 0,
        workingSeconds: null, overtimeSeconds: null, isLate: false, lateMinutes: 0,
        isEarlyDeparture: false, earlyDepartureMinutes: 0, attendancePolicy: 'office',
        source: 'web', checkInAccuracyM: null, checkInInGeofence: null,
        locationPermissionDenied: true, suspiciousFlags: [],
      },
    }),
    getQueuedActionCount: vi.fn().mockReturnValue(0),
    syncOfflineQueue: vi.fn().mockResolvedValue({ synced: 0, failed: 0 }),
  };
});

vi.mock('../../hooks/useAttendanceSocket', () => ({
  useAttendanceSocket: () => ({ connected: true, lastStatusEvent: null, notifications: [] }),
}));

function AuthedHarness() {
  const { login, user } = useAuth();
  useEffect(() => {
    if (!user) login('Manager');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);
  if (!user) return null;
  return <CheckInOut />;
}

function renderPage() {
  return render(
    <AuthProvider>
      <AuthedHarness />
    </AuthProvider>
  );
}

describe('CheckInOut (Task 13, backend-integrated)', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('renders the check-in button when no session exists yet', async () => {
    renderPage();
    await waitFor(() => expect(screen.getByRole('button', { name: /^Check In$/i })).toBeInTheDocument());
  });

  it('performs a check-in and shows a success message', async () => {
    renderPage();
    await waitFor(() => expect(screen.getByRole('button', { name: /^Check In$/i })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: /^Check In$/i }));
    await waitFor(() => expect(screen.getByText(/Checked in successfully/i)).toBeInTheDocument());
  });

  it('shows a clear error banner when the backend rejects check-in outside the geofence', async () => {
    const api = await import('../../services/attendanceApi');
    vi.mocked(api.checkIn).mockRejectedValueOnce(
      new ApiError('outside_geofence', 'You must be within your office location to check in or check out. You appear to be outside the allowed area.', 403)
    );
    renderPage();
    await waitFor(() => expect(screen.getByRole('button', { name: /^Check In$/i })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: /^Check In$/i }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/outside the allowed area/i));
  });

  it('shows a clear error banner when location permission is denied for office attendance', async () => {
    const api = await import('../../services/attendanceApi');
    vi.mocked(api.checkIn).mockRejectedValueOnce(
      new ApiError('location_permission_denied', 'Location permission is required for office check-in/check-out. Please enable location access for this site and try again.', 403)
    );
    renderPage();
    await waitFor(() => expect(screen.getByRole('button', { name: /^Check In$/i })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: /^Check In$/i }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/location permission is required/i));
  });
});
