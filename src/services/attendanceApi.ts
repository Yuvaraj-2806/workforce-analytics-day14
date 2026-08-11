// Client for the real Task 13 backend (server/). Every attendance action is
// tagged with a client-generated idempotency key so that retries -- whether
// from a flaky network or a queued offline action replayed later -- can
// never create a duplicate record; the server enforces this with a unique
// constraint, this client just guarantees the same key is reused on retry.

export const API_BASE_URL = (import.meta as any).env?.VITE_API_BASE_URL || 'http://localhost:4000';
export const WS_BASE_URL = (import.meta as any).env?.VITE_WS_BASE_URL || API_BASE_URL.replace(/^http/, 'ws');

const OFFLINE_QUEUE_KEY = 'attendance_offline_queue_v1';

export type AttendanceStatus = 'checked_in' | 'on_break' | 'working' | 'checked_out';

export interface AttendanceSession {
  id: string;
  userId: string;
  workDate: string;
  status: AttendanceStatus;
  checkInAt: string;
  checkOutAt: string | null;
  totalBreakSeconds: number;
  workingSeconds: number | null;
  overtimeSeconds: number | null;
  isLate: boolean;
  lateMinutes: number;
  isEarlyDeparture: boolean;
  earlyDepartureMinutes: number;
  attendancePolicy: 'office' | 'remote' | 'hybrid';
  source: string;
  checkInAccuracyM: number | null;
  checkInInGeofence: boolean | null;
  locationPermissionDenied: boolean;
  suspiciousFlags: string[];
}

export class ApiError extends Error {
  code: string;
  status: number;
  constructor(code: string, message: string, status: number) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

function newIdempotencyKey(prefix: string) {
  const rand = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : Math.random().toString(36).slice(2);
  return `${prefix}-${rand}`;
}

async function request<T>(token: string, path: string, options: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        ...(options.headers || {}),
      },
    });
  } catch {
    throw new ApiError('offline', 'You appear to be offline. This action has been queued.', 0);
  }
  const isJson = res.headers.get('content-type')?.includes('application/json');
  const body = isJson ? await res.json().catch(() => ({})) : await res.text();
  if (!res.ok) {
    const err = typeof body === 'object' ? body : {};
    throw new ApiError(err.error || 'error', err.message || 'Request failed.', res.status);
  }
  return body as T;
}

export async function login(email: string, password: string) {
  return request<{ token: string; user: any }>('', '/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
}

export interface LocationPayload {
  lat?: number;
  lng?: number;
  accuracy?: number;
  permissionDenied?: boolean;
}

/** Wraps the browser Geolocation API with a clean permission-denied fallback. */
export function getCurrentLocation(): Promise<LocationPayload> {
  return new Promise((resolve) => {
    if (!('geolocation' in navigator)) {
      resolve({ permissionDenied: true });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy }),
      () => resolve({ permissionDenied: true }),
      { enableHighAccuracy: true, timeout: 8000 }
    );
  });
}

// --- Offline queue -----------------------------------------------------
interface QueuedAction {
  type: 'check_in' | 'break_start' | 'break_end' | 'check_out';
  idempotencyKey: string;
  lat?: number;
  lng?: number;
  accuracy?: number;
  permissionDenied?: boolean;
  queuedAt: string;
}

function readQueue(): QueuedAction[] {
  try {
    return JSON.parse(localStorage.getItem(OFFLINE_QUEUE_KEY) || '[]');
  } catch {
    return [];
  }
}
function writeQueue(q: QueuedAction[]) {
  localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(q));
}
export function getQueuedActionCount() {
  return readQueue().length;
}
function enqueue(action: QueuedAction) {
  const q = readQueue();
  q.push(action);
  writeQueue(q);
}

/** Attempts an attendance action; if the network is unreachable, queues it
 * locally with a stable idempotency key for later sync instead of failing. */
async function performOrQueue(
  token: string,
  path: string,
  type: QueuedAction['type'],
  loc: LocationPayload,
  idempotencyKeyPrefix: string
): Promise<{ session: AttendanceSession; queued: boolean }> {
  const idempotencyKey = newIdempotencyKey(idempotencyKeyPrefix);
  try {
    const result = await request<{ session: AttendanceSession }>(token, path, {
      method: 'POST',
      body: JSON.stringify({ ...loc, idempotencyKey }),
    });
    return { session: result.session, queued: false };
  } catch (err) {
    if (err instanceof ApiError && err.code === 'offline') {
      enqueue({ type, idempotencyKey, ...loc, queuedAt: new Date().toISOString() });
      throw err;
    }
    throw err;
  }
}

export const checkIn = (token: string, loc: LocationPayload) => performOrQueue(token, '/api/attendance/check-in', 'check_in', loc, 'checkin');
export const startBreak = (token: string) => performOrQueue(token, '/api/attendance/break/start', 'break_start', {}, 'break-start');
export const endBreak = (token: string) => performOrQueue(token, '/api/attendance/break/end', 'break_end', {}, 'break-end');
export const checkOut = (token: string, loc: LocationPayload) => performOrQueue(token, '/api/attendance/check-out', 'check_out', loc, 'checkout');

/** Replays any queued offline actions in order once connectivity returns. */
export async function syncOfflineQueue(token: string): Promise<{ synced: number; failed: number }> {
  const queue = readQueue();
  if (queue.length === 0) return { synced: 0, failed: 0 };
  const result = await request<{ results: Array<{ idempotencyKey: string; ok: boolean }> }>(token, '/api/attendance/sync', {
    method: 'POST',
    body: JSON.stringify({ actions: queue }),
  });
  const failedKeys = new Set(result.results.filter((r) => !r.ok).map((r) => r.idempotencyKey));
  writeQueue(queue.filter((a) => failedKeys.has(a.idempotencyKey)));
  return { synced: result.results.filter((r) => r.ok).length, failed: failedKeys.size };
}

export const getCurrentSession = (token: string) => request<{ session: AttendanceSession | null }>(token, '/api/attendance/current');
export const getMySessions = (token: string, params: Record<string, string> = {}) =>
  request<{ sessions: AttendanceSession[] }>(token, `/api/attendance/me?${new URLSearchParams(params)}`);
export const getTeamSessions = (token: string, params: Record<string, string> = {}) =>
  request<{ total: number; sessions: any[] }>(token, `/api/attendance/team?${new URLSearchParams(params)}`);
export const getAllSessions = (token: string, params: Record<string, string> = {}) =>
  request<{ total: number; sessions: any[] }>(token, `/api/attendance/all?${new URLSearchParams(params)}`);
export const getLiveStatus = (token: string) => request<{ employees: any[] }>(token, '/api/attendance/live');
export const getSummary = (token: string, period: 'daily' | 'weekly' | 'monthly', params: Record<string, string> = {}) =>
  request<{ period: string; buckets: any[] }>(token, `/api/attendance/summary?period=${period}&${new URLSearchParams(params)}`);

export async function exportCsv(token: string, params: Record<string, string> = {}) {
  const res = await fetch(`${API_BASE_URL}/api/attendance/export?${new URLSearchParams(params)}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new ApiError('export_failed', 'Export failed.', res.status);
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'attendance_export.csv';
  a.click();
  URL.revokeObjectURL(url);
}

export const requestCorrection = (
  token: string,
  payload: { workDate: string; requestedCheckIn?: string; requestedCheckOut?: string; reason: string; sessionId?: string }
) => request<{ correction: any }>(token, '/api/corrections', { method: 'POST', body: JSON.stringify(payload) });

export const getCorrections = (token: string, status?: string) =>
  request<{ corrections: any[] }>(token, `/api/corrections${status ? `?status=${status}` : ''}`);

export const decideCorrection = (token: string, id: string, status: 'approved' | 'rejected', comment?: string) =>
  request<{ correction: any }>(token, `/api/corrections/${id}/decision`, { method: 'POST', body: JSON.stringify({ status, comment }) });

export const getAuditLogs = (token: string, params: Record<string, string> = {}) =>
  request<{ total: number; logs: any[] }>(token, `/api/audit-logs?${new URLSearchParams(params)}`);

export const getNotifications = (token: string) => request<{ notifications: any[] }>(token, '/api/notifications');
