/**
 * ============================================================================
 * ENTERPRISE WORKFORCE - FRONTEND API CLIENT & HEALTH SERVICE
 * ============================================================================
 * 
 * Note: Database connection credentials are securely isolated on the Node.js
 * backend environment (server/.env) and are never exposed to the client.
 */

export interface DatabaseMetrics {
  employeeCount: number;
  attendanceCount: number;
  collectionsCount: number;
}

export interface DatabaseStatusResponse {
  ok: boolean;
  status: 'healthy' | 'degraded';
  service: string;
  version: string;
  timestamp: string;
  uptimeSeconds: number;
  database: {
    status: 'connected' | 'disconnected' | 'connecting' | 'disconnecting' | 'uninitialized';
    connected: boolean;
    host: string | null;
    name: string | null;
    metrics?: DatabaseMetrics;
  };
}

const HEALTH_URL = 'http://localhost:4000/api/v1/health';

/**
 * Checks the live backend status and Mongoose connection state via Express API.
 */
export async function checkDatabaseConnection(): Promise<DatabaseStatusResponse> {
  try {
    const res = await fetch(HEALTH_URL);
    if (!res.ok) {
      throw new Error(`Health check returned status ${res.status}`);
    }
    return await res.json();
  } catch (err: any) {
    try {
      const altRes = await fetch('/api/v1/health');
      if (altRes.ok) {
        const text = await altRes.text();
        if (text.startsWith('{')) return JSON.parse(text);
      }
    } catch {
      // ignore secondary fallback
    }
    throw new Error(err.message || 'Unable to reach backend health endpoint');
  }
}
