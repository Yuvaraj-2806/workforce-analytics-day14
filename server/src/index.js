import http from 'node:http';
import { createApp } from './app.js';
import { initWebSocket } from './ws.js';
import { connectDB, disconnectDB, Company } from './db.js';
import { runSeeder } from './seed.js';

const PORT = process.env.PORT || 4000;

async function startServer() {
  try {
    console.log('[Server] Connecting to MongoDB...');
    await connectDB();

    // Auto-seed if company not found on boot
    const companyCount = await Company.countDocuments();
    if (companyCount === 0) {
      console.log('[Server] No company records found. Running initial deterministic seeder...');
      await runSeeder();
    }

    const app = createApp();
    const server = http.createServer(app);
    initWebSocket(server);

    server.listen(PORT, () => {
      console.log(`[Server] Workforce Analytics & Smart Attendance API listening on http://localhost:${PORT}`);
      console.log(`[Server] Health Endpoint: http://localhost:${PORT}/api/v1/health`);
      console.log(`[Server] WebSocket Endpoint: ws://localhost:${PORT}/ws?token=<jwt>`);
    });

    // Graceful Shutdown
    const handleShutdown = async (signal) => {
      console.log(`\n[Server] Received ${signal}. Starting graceful shutdown...`);
      server.close(async () => {
        console.log('[Server] HTTP and WebSocket listeners closed.');
        await disconnectDB();
        process.exit(0);
      });
    };

    process.on('SIGINT', () => handleShutdown('SIGINT'));
    process.on('SIGTERM', () => handleShutdown('SIGTERM'));
  } catch (err) {
    console.error('[Server] Fatal startup error:', err);
    process.exit(1);
  }
}

startServer();
