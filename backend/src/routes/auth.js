import express from 'express';
import bcrypt from 'bcrypt';
import { body } from 'express-validator';
import User from '../models/User.js';
import { requireAuth, signToken } from '../middleware/auth.js';
import { handleValidation } from '../middleware/validate.js';

const router = express.Router();

function sanitizeUser(user) {
  const { password, ...safe } = user.toObject();
  return safe;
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
      const existing = await User.findOne({ $or: [{ email }, { username }] });
      if (existing) {
        return res.status(409).json({
          status: 'error',
          message: 'Username or email is already registered',
        });
      }

      const passwordHash = await bcrypt.hash(password, 10);
      const user = await User.create({
        username,
        email,
        password: passwordHash,
        role: 'user',
      });

      const token = signToken(user);
      res.status(201).json({ token, user: sanitizeUser(user) });
    } catch (error) {
      next(error);
    }
  }
);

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

      const matched = await bcrypt.compare(password, user.password);
      if (!matched) {
        return res.status(401).json({ status: 'error', message: 'Invalid email or password' });
      }

      const token = signToken(user);
      res.status(200).json({ token, user: sanitizeUser(user) });
    } catch (error) {
      next(error);
    }
  }
);

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

export default router;
