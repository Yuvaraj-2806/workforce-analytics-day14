import express from 'express';
import { User } from '../db.js';
import {
  hashPassword,
  comparePassword,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  authMiddleware,
} from '../auth.js';
import { logAudit } from '../audit.js';

const router = express.Router();

// POST /api/v1/auth/login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'bad_request', message: 'Email and password are required' });
    }

    const user = await User.findOne({ email: email.toLowerCase().trim() })
      .populate('departmentId')
      .populate('teamId')
      .populate('employeeId');

    if (!user) {
      return res.status(401).json({ error: 'invalid_credentials', message: 'Invalid email or password' });
    }

    if (user.status !== 'active') {
      return res.status(403).json({ error: 'account_disabled', message: 'Your account is disabled' });
    }

    const isMatch = await comparePassword(password, user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({ error: 'invalid_credentials', message: 'Invalid email or password' });
    }

    const accessToken = signAccessToken(user);
    const refreshToken = signRefreshToken(user);

    // Persist refresh token with expiration
    const refreshExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    user.refreshTokens.push({ token: refreshToken, expiresAt: refreshExpiresAt });
    // Keep max 5 active refresh tokens per user
    if (user.refreshTokens.length > 5) {
      user.refreshTokens = user.refreshTokens.slice(-5);
    }
    user.lastLoginAt = new Date();
    await user.save();

    await logAudit({
      companyId: user.companyId,
      actorId: user._id,
      actorName: user.name,
      actorRole: user.role,
      action: 'User Login',
      targetType: 'User',
      targetId: user._id,
      status: 'Success',
      ipAddress: req.ip || req.connection.remoteAddress,
      userAgent: req.headers['user-agent'],
    });

    return res.json({
      token: accessToken,
      accessToken,
      refreshToken,
      user: {
        id: String(user._id),
        employeeId: user.employeeId ? String(user.employeeId._id || user.employeeId) : null,
        name: user.name,
        email: user.email,
        role: user.role,
        department: user.departmentId?.name || null,
        departmentId: user.departmentId?._id || user.departmentId || null,
        teamId: user.teamId?._id || user.teamId || null,
        teamName: user.teamId?.name || null,
        companyId: String(user.companyId),
      },
    });
  } catch (err) {
    console.error('[Auth Route] Login error:', err);
    return res.status(500).json({ error: 'server_error', message: 'Internal server error during login' });
  }
});

// POST /api/v1/auth/refresh
router.post('/refresh', async (req, res) => {
  try {
    const { refreshToken } = req.body;
    if (!refreshToken) {
      return res.status(400).json({ error: 'bad_request', message: 'Refresh token is required' });
    }

    const payload = verifyRefreshToken(refreshToken);
    const user = await User.findById(payload.sub).populate('departmentId').populate('teamId');
    if (!user || user.status !== 'active') {
      return res.status(401).json({ error: 'unauthorized', message: 'Invalid session' });
    }

    // Check if refresh token exists in DB and is not expired
    const tokenIndex = user.refreshTokens.findIndex(
      (t) => t.token === refreshToken && new Date(t.expiresAt) > new Date()
    );

    if (tokenIndex === -1) {
      // Possible reuse attack: clear all refresh tokens
      user.refreshTokens = [];
      await user.save();
      return res.status(401).json({ error: 'revoked_token', message: 'Refresh token is revoked or expired' });
    }

    // Rotate refresh token
    const newAccessToken = signAccessToken(user);
    const newRefreshToken = signRefreshToken(user);

    user.refreshTokens.splice(tokenIndex, 1, {
      token: newRefreshToken,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    });
    await user.save();

    return res.json({
      accessToken: newAccessToken,
      refreshToken: newRefreshToken,
    });
  } catch (err) {
    return res.status(401).json({ error: err.message || 'invalid_refresh_token' });
  }
});

// POST /api/v1/auth/logout
router.post('/logout', authMiddleware, async (req, res) => {
  try {
    const { refreshToken } = req.body;
    if (refreshToken && req.user) {
      req.user.refreshTokens = req.user.refreshTokens.filter((t) => t.token !== refreshToken);
      await req.user.save();
    }
    return res.json({ success: true, message: 'Logged out successfully' });
  } catch (err) {
    return res.status(500).json({ error: 'server_error', message: err.message });
  }
});

export default router;
