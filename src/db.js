/**
 * ============================================================================
 * ENTERPRISE WORKFORCE - FRONTEND API CLIENT & HEALTH SERVICE
 * ============================================================================
 * 
 * Note: Database connection credentials are securely isolated on the Node.js
 * backend environment (server/.env) and are never exposed to the client.
 */

const HEALTH_URL = 'http://localhost:4000/api/v1/health';

/**
 * Checks the live backend status and Mongoose connection state via Express API.
 */
export async function checkDatabaseConnection() {
  try {
    const res = await fetch(HEALTH_URL);
    if (!res.ok) throw new Error(`Health check returned status ${res.status}`);
    return await res.json();
  } catch (err) {
    return {
      ok: false,
      status: 'disconnected',
      database: { connected: false, status: 'disconnected' },
      error: err.message,
    };
  }
}
