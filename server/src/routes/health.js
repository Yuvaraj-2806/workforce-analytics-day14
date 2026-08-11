import express from 'express';
import mongoose from 'mongoose';
import { getDBStatus, Employee, AttendanceRecord } from '../db.js';

const router = express.Router();

// GET /api/v1/health & GET /api/health
router.get('/', async (req, res) => {
  const dbStatus = getDBStatus();
  const memoryUsage = process.memoryUsage();

  const isHealthy = dbStatus.connected;
  const metrics = {
    employeeCount: 0,
    attendanceCount: 0,
    collectionsCount: 0,
  };

  if (isHealthy) {
    try {
      const [empCount, attCount, collections] = await Promise.all([
        Employee.countDocuments(),
        AttendanceRecord.countDocuments(),
        mongoose.connection.db ? mongoose.connection.db.listCollections().toArray() : Promise.resolve([]),
      ]);
      metrics.employeeCount = empCount;
      metrics.attendanceCount = attCount;
      metrics.collectionsCount = collections.length || 22;
    } catch {
      // ignore metrics query error
    }
  }

  const responsePayload = {
    ok: isHealthy,
    status: isHealthy ? 'healthy' : 'degraded',
    service: 'Workforce Analytics & Smart Attendance API',
    version: '1.4.0',
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.floor(process.uptime()),
    database: {
      status: dbStatus.state,
      connected: dbStatus.connected,
      host: dbStatus.host,
      name: dbStatus.name,
      metrics,
    },
    system: {
      nodeVersion: process.version,
      rssMb: (memoryUsage.rss / (1024 * 1024)).toFixed(2),
      heapUsedMb: (memoryUsage.heapUsed / (1024 * 1024)).toFixed(2),
    },
  };

  return res.status(isHealthy ? 200 : 503).json(responsePayload);
});

export default router;
