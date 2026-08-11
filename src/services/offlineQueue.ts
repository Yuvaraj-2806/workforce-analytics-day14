import { openDB, IDBPDatabase } from 'idb';

export type OfflineActionType = 'check_in' | 'break' | 'resume' | 'check_out';
export type OfflineActionStatus = 'pending' | 'synced' | 'failed' | 'conflict';

export interface QueuedAttendanceAction {
  id: string; // Unique idempotency key
  actionType: OfflineActionType;
  endpoint: string;
  payload: Record<string, any>;
  timestamp: string; // ISO String
  status: OfflineActionStatus;
  retryCount: number;
  lastAttemptAt?: string;
  nextRetryAt?: string; // Scheduled timestamp for next exponential backoff attempt
  backoffDelayMs?: number;
  error?: string;
}

const DB_NAME = 'WorkforceOfflineDB';
const DB_VERSION = 1;
const STORE_NAME = 'offline_attendance_queue';

// Exponential backoff configuration
export const BACKOFF_CONFIG = {
  initialDelayMs: 1000,   // 1 second base delay
  maxDelayMs: 30000,      // 30 seconds max cap
  factor: 2,              // 2x exponential multiplier
  jitterRatio: 0.25,      // +/- 25% randomized jitter to prevent thundering herd
  maxRetries: 5,          // Max 5 attempts before marking terminal failure
};

let dbPromise: Promise<IDBPDatabase> | null = null;

function getDB() {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
          store.createIndex('status', 'status', { unique: false });
          store.createIndex('timestamp', 'timestamp', { unique: false });
        }
      },
    });
  }
  return dbPromise;
}

/**
 * Calculates genuine exponential backoff with full randomized jitter.
 * Formula: delay = min(initial * factor^retries, max) * (1 + random(-jitter, +jitter))
 */
export function calculateBackoffDelay(retryCount: number): number {
  const baseDelay = Math.min(
    BACKOFF_CONFIG.initialDelayMs * Math.pow(BACKOFF_CONFIG.factor, Math.max(0, retryCount)),
    BACKOFF_CONFIG.maxDelayMs
  );
  const jitterRange = baseDelay * BACKOFF_CONFIG.jitterRatio;
  const jitter = (Math.random() * 2 - 1) * jitterRange;
  return Math.max(BACKOFF_CONFIG.initialDelayMs, Math.round(baseDelay + jitter));
}

export function generateIdempotencyKey(): string {
  return 'idemp_' + Math.random().toString(36).substring(2, 15) + '_' + Date.now();
}

export async function enqueueOfflineAction(
  actionType: OfflineActionType,
  endpoint: string,
  payload: Record<string, any>
): Promise<QueuedAttendanceAction> {
  const db = await getDB();
  const id = payload.idempotencyKey || generateIdempotencyKey();

  const action: QueuedAttendanceAction = {
    id,
    actionType,
    endpoint,
    payload: { ...payload, idempotencyKey: id, source: 'offline_sync' },
    timestamp: new Date().toISOString(),
    status: 'pending',
    retryCount: 0,
    nextRetryAt: new Date().toISOString(),
    backoffDelayMs: 0,
  };

  await db.put(STORE_NAME, action);
  return action;
}

export async function getPendingActions(): Promise<QueuedAttendanceAction[]> {
  const db = await getDB();
  const all = await db.getAll(STORE_NAME);
  return all.filter((a) => a.status === 'pending' || a.status === 'failed');
}

export async function updateActionStatus(
  id: string,
  status: OfflineActionStatus,
  error?: string
): Promise<void> {
  const db = await getDB();
  const action = await db.get(STORE_NAME, id);
  if (action) {
    action.status = status;
    action.lastAttemptAt = new Date().toISOString();
    if (error) action.error = error;

    if (status === 'failed') {
      const nextRetries = (action.retryCount || 0) + 1;
      action.retryCount = nextRetries;

      if (nextRetries < BACKOFF_CONFIG.maxRetries) {
        const delayMs = calculateBackoffDelay(nextRetries);
        action.backoffDelayMs = delayMs;
        action.nextRetryAt = new Date(Date.now() + delayMs).toISOString();
      } else {
        action.nextRetryAt = undefined;
      }
    }

    await db.put(STORE_NAME, action);
  }
}

export async function removeSyncedAction(id: string): Promise<void> {
  const db = await getDB();
  await db.delete(STORE_NAME, id);
}

export async function clearOfflineQueue(): Promise<void> {
  const db = await getDB();
  await db.clear(STORE_NAME);
}

/**
 * Synchronizes pending actions in IndexedDB with the backend server.
 * Strictly honors calculated exponential backoff schedules and idempotency keys.
 */
export async function syncOfflineQueue(
  sendRequestFn: (endpoint: string, payload: any, idempotencyKey: string) => Promise<any>
): Promise<{ synced: number; failed: number; conflicts: number; postponed: number }> {
  const pending = await getPendingActions();
  const now = Date.now();
  let synced = 0;
  let failed = 0;
  let conflicts = 0;
  let postponed = 0;

  // Sort chronologically to preserve user action order
  pending.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

  for (const action of pending) {
    // 1. Check max retries cap
    if (action.retryCount >= BACKOFF_CONFIG.maxRetries) {
      await updateActionStatus(action.id, 'failed', `Terminal failure: Exceeded ${BACKOFF_CONFIG.maxRetries} attempts.`);
      failed++;
      continue;
    }

    // 2. Check if scheduled exponential backoff window has arrived
    if (action.nextRetryAt && new Date(action.nextRetryAt).getTime() > now) {
      postponed++;
      continue; // Skip until backoff delay timer elapses
    }

    try {
      await sendRequestFn(action.endpoint, action.payload, action.id);
      await updateActionStatus(action.id, 'synced');
      await removeSyncedAction(action.id);
      synced++;
    } catch (err: any) {
      if (err.status === 409 || err.code === 'ALREADY_CHECKED_IN' || err.code === 'ALREADY_CHECKED_OUT') {
        // Conflict resolution: mark as conflict and remove from pending queue
        await updateActionStatus(action.id, 'conflict', err.message || 'Action already recorded on server.');
        conflicts++;
      } else {
        await updateActionStatus(action.id, 'failed', err.message || 'Network sync error');
        failed++;
      }
    }
  }

  return { synced, failed, conflicts, postponed };
}
