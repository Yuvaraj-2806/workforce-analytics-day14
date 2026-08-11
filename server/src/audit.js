import { AuditLog } from './db.js';

/**
 * Appends an immutable audit log entry.
 * Password, token, and sensitive fields are sanitized before persistence.
 */
export async function logAudit({
  companyId,
  actorId = null,
  actorName = 'System',
  actorRole = 'System',
  action,
  targetType = 'General',
  targetId = '',
  status = 'Success',
  ipAddress = '127.0.0.1',
  userAgent = '',
  details = {},
}) {
  try {
    // Sanitize any potential sensitive keys from details
    const sanitizedDetails = { ...details };
    const sensitiveKeys = ['password', 'passwordHash', 'token', 'refreshToken', 'secret', 'jwt'];
    for (const key of Object.keys(sanitizedDetails)) {
      if (sensitiveKeys.some(s => key.toLowerCase().includes(s))) {
        sanitizedDetails[key] = '[REDACTED]';
      }
    }

    if (!companyId) return;

    await AuditLog.create({
      companyId,
      actorId,
      actorName,
      actorRole,
      action,
      targetType,
      targetId: String(targetId || ''),
      status,
      ipAddress,
      userAgent,
      details: sanitizedDetails,
      timestamp: new Date(),
    });
  } catch (err) {
    // Do not crash the caller if audit write fails, but log safely to console
    console.error('[AuditLog] Failed to record audit log:', err.message);
  }
}
