import jwt from 'jsonwebtoken';
import User from '../models/User.js';

export const USER_SAFE_SELECT =
  '-password -verificationCodeHash -verificationExpiresAt -failedLoginAttempts -lockUntil';

export function sanitizeUser(user) {
  if (!user) {
    return null;
  }
  const source = typeof user.toObject === 'function' ? user.toObject() : user;
  const {
    password,
    verificationCodeHash,
    verificationExpiresAt,
    failedLoginAttempts,
    lockUntil,
    ...safe
  } = source;
  return safe;
}

function getJwtSecret() {
  return process.env.JWT_SECRET || 'replace_with_secret';
}

export function signToken(user) {
  return jwt.sign(
    { sub: user._id.toString(), role: user.role },
    getJwtSecret(),
    { expiresIn: process.env.JWT_EXPIRES_IN || '1d' }
  );
}

function extractBearerToken(req) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    return null;
  }
  return header.slice(7).trim() || null;
}

function verifyToken(token) {
  try {
    return jwt.verify(token, getJwtSecret());
  } catch {
    return null;
  }
}

export async function requireAuth(req, res, next) {
  const token = extractBearerToken(req);
  if (!token) {
    return res.status(401).json({ status: 'error', message: 'Authentication required' });
  }

  const payload = verifyToken(token);
  if (!payload) {
    return res.status(401).json({ status: 'error', message: 'Invalid or expired token' });
  }

  let user;
  try {
    user = await User.findById(payload.sub).select(USER_SAFE_SELECT);
  } catch (error) {
    return next(error);
  }

  if (!user) {
    return res.status(401).json({ status: 'error', message: 'Invalid token' });
  }

  if (user.status === 'suspended') {
    return res.status(403).json({ status: 'error', message: 'Account suspended' });
  }

  req.user = user;
  next();
}

export async function optionalAuth(req, res, next) {
  const token = extractBearerToken(req);
  if (!token) {
    return next();
  }

  const payload = verifyToken(token);
  if (!payload) {
    return next();
  }

  try {
    const user = await User.findById(payload.sub).select(USER_SAFE_SELECT);
    if (user && user.status !== 'suspended') {
      req.user = user;
    }
  } catch (error) {
    return next(error);
  }

  next();
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ status: 'error', message: 'Insufficient permissions' });
    }
    next();
  };
}

export function requireVerified(req, res, next) {
  if (!req.user?.isVerified) {
    return res.status(403).json({
      status: 'error',
      message: 'Email verification required before editing',
    });
  }
  next();
}
