import crypto from 'node:crypto';
import express from 'express';
import bcrypt from 'bcrypt';
import { body } from 'express-validator';
import User from '../models/User.js';
import { requireAuth, sanitizeUser, signToken } from '../middleware/auth.js';
import { handleValidation } from '../middleware/validate.js';
import { isOtpPreviewAllowed, sendVerificationCode } from '../utils/mailer.js';

const router = express.Router();

const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_COOLDOWN_MS = 60 * 1000;
const MAX_FAILED_LOGINS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000;

function generateOtpCode() {
  return String(crypto.randomInt(100000, 1000000));
}

async function issueVerificationToken() {
  const code = generateOtpCode();
  const verificationCodeHash = await bcrypt.hash(code, 10);
  const now = Date.now();
  return {
    code,
    verificationCodeHash,
    verificationExpiresAt: new Date(now + OTP_TTL_MS),
    lastVerificationSentAt: new Date(now),
  };
}

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function getPreviewField(mail) {
  return isOtpPreviewAllowed() && mail.delivery === 'console' && mail.previewCode
    ? { devPreviewCode: mail.previewCode }
    : {};
}

router.post(
  '/register',
  [
    body('username')
      .isString()
      .trim()
      .isLength({ min: 3, max: 30 })
      .withMessage('Username must be between 3 and 30 characters'),
    body('email').isString().trim().toLowerCase().isEmail().withMessage('Valid email is required'),
    body('password')
      .isString()
      .isLength({ min: 6 })
      .withMessage('Password must be at least 6 characters'),
  ],
  handleValidation,
  async (req, res, next) => {
    try {
      const { username, email, password } = req.body;
      const existing = await User.findOne({
        $or: [{ email }, { username: new RegExp(`^${escapeRegex(username)}$`, 'i') }],
      });
      if (existing) {
        return res.status(409).json({
          status: 'error',
          message: 'Username or email is already registered',
        });
      }

      const passwordHash = await bcrypt.hash(password, 10);
      const { code, verificationCodeHash, verificationExpiresAt, lastVerificationSentAt } =
        await issueVerificationToken();

      const user = await User.create({
        username,
        email,
        password: passwordHash,
        role: 'user',
        status: 'active',
        isVerified: false,
        verificationCodeHash,
        verificationExpiresAt,
        lastVerificationSentAt,
      });

      const mail = await sendVerificationCode(email, username, code);
      const token = signToken(user);
      res.status(201).json({
        token,
        user: sanitizeUser(user),
        verificationRequired: true,
        ...getPreviewField(mail),
      });
    } catch (error) {
      next(error);
    }
  }
);

router.post(
  '/verify-email',
  requireAuth,
  [
    body('code')
      .isString()
      .withMessage('A 6-digit verification code is required')
      .bail()
      .trim()
      .matches(/^\d{6}$/)
      .withMessage('A 6-digit verification code is required'),
  ],
  handleValidation,
  async (req, res, next) => {
    try {
      const user = await User.findById(req.user._id);
      if (!user) {
        return res.status(401).json({ status: 'error', message: 'Invalid token' });
      }

      if (user.isVerified) {
        return res.status(200).json({ user: sanitizeUser(user) });
      }

      if (
        !user.verificationCodeHash ||
        !user.verificationExpiresAt ||
        user.verificationExpiresAt.getTime() < Date.now()
      ) {
        return res.status(400).json({
          status: 'error',
          message: 'Verification code is missing or expired',
        });
      }

      const matched = await bcrypt.compare(req.body.code, user.verificationCodeHash);
      if (!matched) {
        return res.status(400).json({ status: 'error', message: 'Invalid verification code' });
      }

      user.isVerified = true;
      user.verificationCodeHash = '';
      user.verificationExpiresAt = null;
      await user.save();

      res.status(200).json({ user: sanitizeUser(user) });
    } catch (error) {
      next(error);
    }
  }
);

router.post('/resend-code', requireAuth, async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(401).json({ status: 'error', message: 'Invalid token' });
    }

    if (user.isVerified) {
      return res.status(400).json({ status: 'error', message: 'Email is already verified' });
    }

    if (user.lastVerificationSentAt) {
      const elapsedMs = Date.now() - user.lastVerificationSentAt.getTime();
      if (elapsedMs < OTP_COOLDOWN_MS) {
        const remainingSeconds = Math.ceil((OTP_COOLDOWN_MS - elapsedMs) / 1000);
        return res.status(429).json({
          status: 'error',
          message: `Please wait ${remainingSeconds}s before requesting another code`,
        });
      }
    }

    const { code, verificationCodeHash, verificationExpiresAt, lastVerificationSentAt } =
      await issueVerificationToken();

    user.verificationCodeHash = verificationCodeHash;
    user.verificationExpiresAt = verificationExpiresAt;
    user.lastVerificationSentAt = lastVerificationSentAt;
    await user.save();

    const mail = await sendVerificationCode(user.email, user.username, code);
    res.status(200).json({
      status: 'ok',
      message: 'Verification code sent',
      ...getPreviewField(mail),
    });
  } catch (error) {
    next(error);
  }
});

router.post(
  '/login',
  [
    body('email').isString().trim().toLowerCase().isEmail().withMessage('Valid email is required'),
    body('password').isString().notEmpty().withMessage('Password is required'),
  ],
  handleValidation,
  async (req, res, next) => {
    try {
      const { email, password } = req.body;
      const user = await User.findOne({ email });
      if (!user) {
        return res.status(401).json({ status: 'error', message: 'Invalid email or password' });
      }

      if (user.status === 'suspended') {
        return res.status(403).json({ status: 'error', message: 'Account suspended' });
      }

      if (user.lockUntil && user.lockUntil.getTime() > Date.now()) {
        return res.status(429).json({
          status: 'error',
          message: 'Account temporarily locked due to failed attempts',
        });
      }

      if (user.lockUntil && user.lockUntil.getTime() <= Date.now()) {
        user.failedLoginAttempts = 0;
        user.lockUntil = null;
      }

      const matched = await bcrypt.compare(password, user.password);
      if (!matched) {
        user.failedLoginAttempts = (user.failedLoginAttempts || 0) + 1;
        if (user.failedLoginAttempts >= MAX_FAILED_LOGINS) {
          user.lockUntil = new Date(Date.now() + LOCK_DURATION_MS);
          await user.save();
          return res.status(429).json({
            status: 'error',
            message: 'Account temporarily locked due to failed attempts',
          });
        }

        await user.save();
        return res.status(401).json({ status: 'error', message: 'Invalid email or password' });
      }

      user.failedLoginAttempts = 0;
      user.lockUntil = null;
      user.lastLoginAt = new Date();
      await user.save();

      const token = signToken(user);
      res.status(200).json({ token, user: sanitizeUser(user) });
    } catch (error) {
      next(error);
    }
  }
);

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: sanitizeUser(req.user) });
});

export default router;
