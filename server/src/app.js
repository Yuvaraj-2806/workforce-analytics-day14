import express from 'express';
import cors from 'cors';

import authRoutes from './routes/auth.js';
import healthRoutes from './routes/health.js';
import organizationRoutes from './routes/organization.js';
import employeesRoutes from './routes/employees.js';
import analyticsRoutes from './routes/analytics.js';
import attendanceRoutes from './routes/attendance.js';
import correctionsRoutes from './routes/corrections.js';
import auditRoutes from './routes/audit.js';
import notificationsRoutes from './routes/notifications.js';

export function createApp() {
  const app = express();

  app.use(cors({
    origin: process.env.CLIENT_URL || '*',
    credentials: true,
  }));
  app.use(express.json({ limit: '10mb' }));

  // v1 API Routes
  app.use('/api/v1/health', healthRoutes);
  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1', organizationRoutes);
  app.use('/api/v1/employees', employeesRoutes);
  app.use('/api/v1/analytics', analyticsRoutes);
  app.use('/api/v1/attendance/corrections', correctionsRoutes);
  app.use('/api/v1/attendance', attendanceRoutes);
  app.use('/api/v1/audit-logs', auditRoutes);
  app.use('/api/v1/notifications', notificationsRoutes);

  // Backward compatibility aliases for Task 13 legacy routes
  app.use('/api/health', healthRoutes);
  app.use('/api/auth', authRoutes);
  app.use('/api/attendance', attendanceRoutes);
  app.use('/api/corrections', correctionsRoutes);
  app.use('/api/audit-logs', auditRoutes);
  app.use('/api/notifications', notificationsRoutes);

  // 404 handler
  app.use((req, res) => {
    res.status(404).json({ error: 'not_found', message: `Route ${req.method} ${req.originalUrl} not found` });
  });

  // Centralized Error Handler
  app.use((err, req, res, next) => {
    const status = err.status || 500;
    const message = err.message || 'Internal Server Error';
    const code = err.code || (status === 500 ? 'server_error' : 'request_error');

    if (status === 500) {
      console.error(`[Error] ${req.method} ${req.originalUrl}:`, err);
    }

    res.status(status).json({
      error: code,
      message,
      ...(err.details ? { details: err.details } : {}),
    });
  });

  return app;
}
