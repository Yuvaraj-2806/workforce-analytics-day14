import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { User, Employee, Company } from './db.js';

const JWT_SECRET = process.env.JWT_SECRET || 'super_secret_jwt_key_task14_production_ready_enterprise';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '8h';
const JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'super_secret_refresh_jwt_key_task14_production';
const JWT_REFRESH_EXPIRES_IN = process.env.JWT_REFRESH_EXPIRES_IN || '7d';

export async function hashPassword(plainText) {
  const salt = await bcrypt.genSalt(10);
  return bcrypt.hash(plainText, salt);
}

export async function comparePassword(plainText, passwordHash) {
  return bcrypt.compare(plainText, passwordHash);
}

export function signAccessToken(user) {
  return jwt.sign(
    {
      sub: String(user._id || user.id),
      email: user.email,
      name: user.name,
      role: user.role,
      companyId: String(user.companyId),
      departmentId: user.departmentId ? String(user.departmentId) : null,
      teamId: user.teamId ? String(user.teamId) : null,
      employeeId: user.employeeId ? String(user.employeeId) : null,
    },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES_IN }
  );
}

export function signRefreshToken(user) {
  return jwt.sign(
    {
      sub: String(user._id || user.id),
      role: user.role,
      companyId: String(user.companyId),
      jti: Math.random().toString(36).substring(2) + Date.now(),
    },
    JWT_REFRESH_SECRET,
    { expiresIn: JWT_REFRESH_EXPIRES_IN }
  );
}

export function verifyAccessToken(token) {
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      const error = new Error('session_expired');
      error.status = 401;
      throw error;
    }
    const error = new Error('invalid_token');
    error.status = 401;
    throw error;
  }
}

export function verifyRefreshToken(token) {
  try {
    return jwt.verify(token, JWT_REFRESH_SECRET);
  } catch (err) {
    const error = new Error('invalid_refresh_token');
    error.status = 401;
    throw error;
  }
}

export async function authMiddleware(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'unauthorized', message: 'Bearer token required' });
    }

    const token = authHeader.split(' ')[1];
    const payload = verifyAccessToken(token);

    const user = await User.findById(payload.sub).populate('departmentId').populate('teamId');
    if (!user || user.status !== 'active') {
      return res.status(401).json({ error: 'unauthorized', message: 'User account not found or inactive' });
    }

    req.user = user;
    req.authScope = {
      role: user.role,
      companyId: user.companyId,
      departmentId: user.departmentId?._id || user.departmentId,
      departmentName: user.departmentId?.name || null,
      teamId: user.teamId?._id || user.teamId,
      userId: user._id,
      employeeId: user.employeeId,
    };

    next();
  } catch (err) {
    const status = err.status || 401;
    return res.status(status).json({ error: err.message || 'unauthorized' });
  }
}

export function requireRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'unauthorized' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ 
        error: 'forbidden', 
        message: `Action requires one of: ${allowedRoles.join(', ')}. Current role: ${req.user.role}` 
      });
    }
    next();
  };
}
