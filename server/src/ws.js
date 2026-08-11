import { WebSocketServer } from 'ws';
import url from 'node:url';
import { verifyAccessToken } from './auth.js';
import { User } from './db.js';

let wss = null;
const clients = new Map(); // ws -> { userId, role, companyId, departmentId, teamId }

export function initWebSocket(server) {
  wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', async (ws, req) => {
    try {
      const parsedUrl = url.parse(req.url, true);
      const token = parsedUrl.query?.token;

      if (!token) {
        ws.close(4001, 'Token missing');
        return;
      }

      const payload = verifyAccessToken(token);
      const user = await User.findById(payload.sub);
      if (!user || user.status !== 'active') {
        ws.close(4002, 'User unauthorized');
        return;
      }

      clients.set(ws, {
        userId: String(user._id),
        role: user.role,
        companyId: String(user.companyId),
        departmentId: user.departmentId ? String(user.departmentId) : null,
        teamId: user.teamId ? String(user.teamId) : null,
      });

      ws.send(JSON.stringify({ type: 'connected', message: 'WebSocket subscription established' }));

      ws.on('close', () => {
        clients.delete(ws);
      });

      ws.on('error', () => {
        clients.delete(ws);
      });
    } catch (err) {
      ws.close(4003, 'Authentication failed');
    }
  });

  return wss;
}

export function broadcastAttendanceUpdate(data) {
  if (!wss || clients.size === 0) return;

  const payload = JSON.stringify({ type: 'attendance_update', data, timestamp: new Date().toISOString() });

  for (const [ws, meta] of clients.entries()) {
    if (ws.readyState !== 1) continue;

    // Filter by company
    if (meta.companyId !== String(data.companyId)) continue;

    // RBAC scoping
    if (meta.role === 'Admin' || meta.role === 'HR') {
      ws.send(payload);
    } else if (meta.role === 'Manager' && meta.departmentId && meta.departmentId === String(data.departmentId)) {
      ws.send(payload);
    } else if (meta.role === 'TeamLead' && meta.teamId && meta.teamId === String(data.teamId)) {
      ws.send(payload);
    } else if (meta.userId === String(data.userId)) {
      ws.send(payload);
    }
  }
}

export function pushNotification(userId, notification) {
  if (!wss || clients.size === 0) return;

  const payload = JSON.stringify({ type: 'notification', data: notification, timestamp: new Date().toISOString() });

  for (const [ws, meta] of clients.entries()) {
    if (ws.readyState === 1 && meta.userId === String(userId)) {
      ws.send(payload);
    }
  }
}
