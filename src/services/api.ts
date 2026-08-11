import {
  enqueueOfflineAction,
  syncOfflineQueue,
  generateIdempotencyKey,
} from './offlineQueue';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:4000/api/v1';

function getToken(): string | null {
  return sessionStorage.getItem('auth_token') || localStorage.getItem('auth_token');
}

export function setToken(token: string | null) {
  if (token) {
    sessionStorage.setItem('auth_token', token);
    localStorage.setItem('auth_token', token);
  } else {
    sessionStorage.removeItem('auth_token');
    localStorage.removeItem('auth_token');
  }
}

export function getRefreshToken(): string | null {
  return localStorage.getItem('refresh_token');
}

export function setRefreshToken(token: string | null) {
  if (token) {
    localStorage.setItem('refresh_token', token);
  } else {
    localStorage.removeItem('refresh_token');
  }
}

async function request<T = any>(
  endpoint: string,
  options: RequestInit = {},
  idempotencyKey?: string
): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> || {}),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  if (idempotencyKey) {
    headers['X-Idempotency-Key'] = idempotencyKey;
  }

  const url = `${API_BASE}${endpoint}`;

  try {
    const res = await fetch(url, { ...options, headers });

    if (res.status === 401 && !endpoint.includes('/auth/login') && !endpoint.includes('/auth/refresh')) {
      // Try refresh token
      const refToken = getRefreshToken();
      if (refToken) {
        try {
          const refreshRes = await fetch(`${API_BASE}/auth/refresh`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ refreshToken: refToken }),
          });
          if (refreshRes.ok) {
            const data = await refreshRes.json();
            setToken(data.accessToken);
            if (data.refreshToken) setRefreshToken(data.refreshToken);
            headers['Authorization'] = `Bearer ${data.accessToken}`;
            const retryRes = await fetch(url, { ...options, headers });
            return await retryRes.json();
          }
        } catch {
          // Refresh failed
        }
      }
    }

    const data = await res.json();
    if (!res.ok) {
      const error: any = new Error(data.message || 'API request failed');
      error.status = res.status;
      error.code = data.error;
      error.details = data.details;
      throw error;
    }
    return data;
  } catch (err: any) {
    if (!navigator.onLine || err.message?.includes('Failed to fetch') || err.message?.includes('NetworkError')) {
      err.isOffline = true;
    }
    throw err;
  }
}

// 1. Auth APIs
export const authApi = {
  async login(email: string, password: string) {
    const res = await request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    if (res.accessToken) setToken(res.accessToken);
    if (res.refreshToken) setRefreshToken(res.refreshToken);
    return res;
  },
  async logout() {
    const refToken = getRefreshToken();
    try {
      await request('/auth/logout', {
        method: 'POST',
        body: JSON.stringify({ refreshToken: refToken }),
      });
    } finally {
      setToken(null);
      setRefreshToken(null);
    }
  },
};

// 2. Organization APIs
export const orgApi = {
  async getLocations() {
    return request('/locations');
  },
  async getDepartments() {
    return request('/departments');
  },
  async getTeams(departmentId?: string) {
    const query = departmentId ? `?departmentId=${encodeURIComponent(departmentId)}` : '';
    return request(`/teams${query}`);
  },
};

// 3. Employee APIs
export const employeeApi = {
  async getEmployees(params: Record<string, any> = {}) {
    const query = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null && v !== '') {
        query.append(k, String(v));
      }
    }
    return request(`/employees?${query.toString()}`);
  },
  async getAllEmployees(params: Record<string, any> = {}): Promise<any[]> {
    let allEmployees: any[] = [];
    let page = 1;
    let totalPages = 1;

    while (page <= totalPages) {
      const res = await this.getEmployees({ ...params, page, limit: 100 });
      const rawList = Array.isArray(res.data) ? res.data : (res.data?.employees || []);
      allEmployees = allEmployees.concat(rawList);

      if (res.pagination && typeof res.pagination.totalPages === 'number') {
        totalPages = res.pagination.totalPages;
      } else {
        break;
      }
      page += 1;
    }
    return allEmployees;
  },
  async getEmployeeById(id: string) {
    return request(`/employees/${id}`);
  },
};

// 4. Analytics APIs
export const analyticsApi = {
  async getWorkforce() {
    return request('/analytics/workforce');
  },
  async getRoles() {
    return request('/analytics/roles');
  },
  async getEmploymentStatus() {
    return request('/analytics/employment-status');
  },
  async getRisk() {
    return request('/analytics/risk');
  },
  async getSkillGap() {
    return request('/analytics/skill-gap');
  },
  async getTeamProductivity() {
    return request('/analytics/team-productivity');
  },
  async getPerformanceTrends() {
    return request('/analytics/performance-trends');
  },
  async getWorkload() {
    return request('/analytics/workload');
  },
  async getAttendanceTrends() {
    return request('/analytics/attendance-trends');
  },
  async getHiring() {
    return request('/analytics/hiring');
  },
  async getDepartments() {
    return request('/analytics/departments');
  },
  async getSkills() {
    return request('/analytics/skills');
  },
  async getAttendance() {
    return request('/analytics/attendance');
  },
  async getProductivity() {
    return request('/analytics/productivity');
  },
};

// 5. Smart Attendance APIs (with IndexedDB Offline Queue integration)
export const attendanceApi = {
  async getStatus() {
    return request('/attendance/status');
  },
  async checkIn(params: { latitude?: number; longitude?: number; accuracyMeters?: number; permissionDenied?: boolean }) {
    const idempKey = generateIdempotencyKey();
    try {
      return await request('/attendance/check-in', {
        method: 'POST',
        body: JSON.stringify({ ...params, idempotencyKey: idempKey }),
      }, idempKey);
    } catch (err: any) {
      if (err.isOffline || !navigator.onLine) {
        await enqueueOfflineAction('check_in', '/attendance/check-in', { ...params, idempotencyKey: idempKey });
        return {
          success: true,
          offline: true,
          message: 'Offline: Check-in queued locally in IndexedDB. Will sync automatically when reconnected.',
        };
      }
      throw err;
    }
  },
  async startBreak(reason = 'Lunch / Rest break') {
    const idempKey = generateIdempotencyKey();
    try {
      return await request('/attendance/break', {
        method: 'POST',
        body: JSON.stringify({ reason, idempotencyKey: idempKey }),
      }, idempKey);
    } catch (err: any) {
      if (err.isOffline || !navigator.onLine) {
        await enqueueOfflineAction('break', '/attendance/break', { reason, idempotencyKey: idempKey });
        return {
          success: true,
          offline: true,
          message: 'Offline: Break started and saved in IndexedDB.',
        };
      }
      throw err;
    }
  },
  async resumeWork() {
    const idempKey = generateIdempotencyKey();
    try {
      return await request('/attendance/resume', {
        method: 'POST',
        body: JSON.stringify({ idempotencyKey: idempKey }),
      }, idempKey);
    } catch (err: any) {
      if (err.isOffline || !navigator.onLine) {
        await enqueueOfflineAction('resume', '/attendance/resume', { idempotencyKey: idempKey });
        return {
          success: true,
          offline: true,
          message: 'Offline: Resumed from break and saved in IndexedDB.',
        };
      }
      throw err;
    }
  },
  async checkOut() {
    const idempKey = generateIdempotencyKey();
    try {
      return await request('/attendance/check-out', {
        method: 'POST',
        body: JSON.stringify({ idempotencyKey: idempKey }),
      }, idempKey);
    } catch (err: any) {
      if (err.isOffline || !navigator.onLine) {
        await enqueueOfflineAction('check_out', '/attendance/check-out', { idempotencyKey: idempKey });
        return {
          success: true,
          offline: true,
          message: 'Offline: Check-out saved locally in IndexedDB.',
        };
      }
      throw err;
    }
  },
  async getHistory(params: Record<string, any> = {}) {
    const query = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null && v !== '') {
        query.append(k, String(v));
      }
    }
    return request(`/attendance/history?${query.toString()}`);
  },
  async getLive() {
    return request('/attendance/live');
  },
  async syncOffline() {
    return syncOfflineQueue(async (endpoint, payload, idempKey) => {
      return request(endpoint, {
        method: 'POST',
        body: JSON.stringify(payload),
      }, idempKey);
    });
  },
};

// 6. Correction APIs
export const correctionsApi = {
  async submit(data: { workDate: string; requestedCheckIn: string; requestedCheckOut: string; reason: string; attendanceRecordId?: string }) {
    return request('/attendance/corrections', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },
  async getList(status?: string) {
    const query = status ? `?status=${encodeURIComponent(status)}` : '';
    return request(`/attendance/corrections${query}`);
  },
  async approve(id: string, comment?: string) {
    return request(`/attendance/corrections/${id}/approve`, {
      method: 'PATCH',
      body: JSON.stringify({ comment }),
    });
  },
  async reject(id: string, comment?: string) {
    return request(`/attendance/corrections/${id}/reject`, {
      method: 'PATCH',
      body: JSON.stringify({ comment }),
    });
  },
};

// 7. Audit Log APIs
export const auditApi = {
  async getLogs(params: Record<string, any> = {}) {
    const query = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null && v !== '') {
        query.append(k, String(v));
      }
    }
    return request(`/audit-logs?${query.toString()}`);
  },
};

// 8. Notification APIs
export const notificationApi = {
  async getNotifications() {
    return request('/notifications');
  },
  async markRead(id: string) {
    return request(`/notifications/${id}/read`, { method: 'PATCH' });
  },
  async markAllRead() {
    return request('/notifications/mark-all-read', { method: 'PATCH' });
  },
};

// Listen for reconnection and automatically sync IndexedDB offline queue
if (typeof window !== 'undefined') {
  window.addEventListener('online', async () => {
    console.log('[Offline Sync] Device is back online. Synchronizing IndexedDB queue...');
    try {
      const result = await attendanceApi.syncOffline();
      console.log('[Offline Sync] Sync result:', result);
    } catch (err) {
      console.error('[Offline Sync] Auto sync error:', err);
    }
  });
}
