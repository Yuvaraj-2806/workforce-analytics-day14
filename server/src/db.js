import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '..', '.env') });

let memoryServerInstance = null;

export async function connectDB(customUri = null) {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  const uri = customUri || process.env.MONGODB_URI || 'mongodb://localhost:27017/workforce_analytics';

  try {
    if (uri === 'memory' || process.env.NODE_ENV === 'test') {
      try {
        const { MongoMemoryServer } = await import('mongodb-memory-server');
        if (!memoryServerInstance) {
          memoryServerInstance = await MongoMemoryServer.create();
        }
        const memUri = memoryServerInstance.getUri();
        await mongoose.connect(memUri);
        console.log(`[MongoDB] Connected to In-Memory Database: ${memUri}`);
        return mongoose.connection;
      } catch (memErr) {
        console.warn(`[MongoDB] MongoMemoryServer not available, attempting local MongoDB connection...`, memErr.message);
      }
    }

    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 10000,
      tlsAllowInvalidCertificates: true,
    });
    console.log(`[MongoDB] Connected to database: ${mongoose.connection.host}/${mongoose.connection.name}`);
    return mongoose.connection;
  } catch (err) {
    console.warn(`[MongoDB] Connection to primary URI failed (${err.message}). Attempting fallback to MongoMemoryServer...`);
    try {
      const { MongoMemoryServer } = await import('mongodb-memory-server');
      if (!memoryServerInstance) {
        memoryServerInstance = await MongoMemoryServer.create();
      }
      const memUri = memoryServerInstance.getUri();
      await mongoose.connect(memUri);
      console.log(`[MongoDB] Connected to Fallback In-Memory Database: ${memUri}`);
      return mongoose.connection;
    } catch (fallbackErr) {
      console.error(`[MongoDB] Critical: Failed to establish database connection.`, fallbackErr);
      throw err;
    }
  }
}

export async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  if (memoryServerInstance) {
    await memoryServerInstance.stop();
    memoryServerInstance = null;
  }
  console.log('[MongoDB] Disconnected successfully');
}

export function getDBStatus() {
  const states = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting',
    99: 'uninitialized',
  };
  const stateCode = mongoose.connection.readyState;
  return {
    state: states[stateCode] || 'unknown',
    code: stateCode,
    connected: stateCode === 1,
    host: mongoose.connection.host || null,
    name: mongoose.connection.name || null,
  };
}

export function isValidObjectId(id) {
  if (!id) return false;
  return mongoose.Types.ObjectId.isValid(id) && (String(new mongoose.Types.ObjectId(id)) === String(id));
}

export async function runInTransaction(workFn) {
  // Check if current MongoDB deployment supports replica set transactions
  const session = await mongoose.startSession();
  try {
    session.startTransaction();
    const result = await workFn(session);
    await session.commitTransaction();
    return result;
  } catch (err) {
    // If standalone MongoDB doesn't support transactions, fallback to direct execution
    if (err.message && err.message.includes('Transactions are not supported')) {
      return await workFn(null);
    }
    await session.abortTransaction();
    throw err;
  } finally {
    session.endSession();
  }
}

export function nowIso() {
  return new Date().toISOString();
}

// Re-export all 22 Models
export * from './models/index.js';
