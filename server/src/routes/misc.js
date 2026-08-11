import { Router } from 'express';
import { db } from '../db.js';
import { requireAuth, requireRole } from '../auth.js';

export const auditRouter = Router();
auditRouter.use(requireAuth, requireRole('Admin', 'HR'));

auditRouter.get('/', (req, res) => {
  const { limit = 50, offset = 0, action, status } = req.query;
  let sql = 'SELECT * FROM audit_logs WHERE 1=1';
  const params = [];
  if (action) { sql += ' AND action LIKE ?'; params.push(`%${action}%`); }
  if (status) { sql += ' AND status = ?'; params.push(status); }
  const total = db.prepare(sql.replace('SELECT *', 'SELECT COUNT(*) c')).get(...params).c;
  sql += ' ORDER BY at DESC LIMIT ? OFFSET ?';
  params.push(Number(limit), Number(offset));
  const rows = db.prepare(sql).all(...params);
  res.json({ total, logs: rows.map((r) => ({ ...r, details: r.details ? JSON.parse(r.details) : {} })) });
});

export const configRouter = Router();
configRouter.use(requireAuth);

configRouter.get('/shifts', (req, res) => {
  res.json({ shifts: db.prepare('SELECT * FROM shift_configs').all() });
});

configRouter.get('/geofences', (req, res) => {
  res.json({ geofences: db.prepare('SELECT id, name, radius_meters, active FROM geofences').all() });
});

export const notificationsRouter = Router();
notificationsRouter.use(requireAuth);

notificationsRouter.get('/', (req, res) => {
  const rows = db.prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50').all(req.auth.id);
  res.json({ notifications: rows });
});

notificationsRouter.post('/:id/read', (req, res) => {
  db.prepare('UPDATE notifications SET read = 1 WHERE id = ? AND user_id = ?').run(req.params.id, req.auth.id);
  res.json({ ok: true });
});
