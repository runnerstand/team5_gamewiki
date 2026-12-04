import express from 'express';
import { body, param } from 'express-validator';
import User from '../models/User.js';
import Game from '../models/Game.js';
import Revision from '../models/Revision.js';
import Notification from '../models/Notification.js';
import { requireAuth, requireRole, sanitizeUser } from '../middleware/auth.js';
import { handleValidation } from '../middleware/validate.js';

const router = express.Router();

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isValidOptionalHttpUrl(value) {
  if (!value) {
    return true;
  }
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    return false;
  }
  return parsed.protocol === 'http:' || parsed.protocol === 'https:';
}

router.get('/', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const [users, counts] = await Promise.all([
      User.find().sort({ createdAt: -1 }),
      Revision.aggregate([{ $group: { _id: '$editor', count: { $sum: 1 } } }]),
    ]);

    const countMap = new Map(
      counts.filter((entry) => entry._id).map((entry) => [entry._id.toString(), entry.count])
    );

    res.json(
      users.map((u) => ({
        ...sanitizeUser(u),
        revisionCount: countMap.get(u._id.toString()) || 0,
      }))
    );
  } catch (error) {
    next(error);
  }
});

router.put(
  '/me',
  requireAuth,
  [
    body('bio')
      .optional()
      .isString()
      .trim()
      .isLength({ max: 300 })
      .withMessage('Bio must be at most 300 characters'),
    body('avatarUrl')
      .optional()
      .isString()
      .trim()
      .custom(isValidOptionalHttpUrl)
      .withMessage('Avatar URL must be a valid http:// or https:// URL'),
  ],
  handleValidation,
  async (req, res, next) => {
    try {
      const updates = {};
      if (req.body.bio !== undefined) {
        updates.bio = req.body.bio;
      }
      if (req.body.avatarUrl !== undefined) {
        updates.avatarUrl = req.body.avatarUrl;
      }

      const updated =
        Object.keys(updates).length > 0
          ? await User.findByIdAndUpdate(
              req.user._id,
              { $set: updates },
              { new: true, runValidators: true }
            )
          : await User.findById(req.user._id);

      if (!updated) {
        return res.status(404).json({ status: 'error', message: 'User not found' });
      }

      res.json({ user: sanitizeUser(updated) });
    } catch (error) {
      next(error);
    }
  }
);

router.patch(
  '/:id/role',
  requireAuth,
  requireRole('admin'),
  [
    param('id').isMongoId().withMessage('Valid user ID is required'),
    body('role').isIn(['user', 'admin']).withMessage('Role must be user or admin'),
  ],
  handleValidation,
  async (req, res, next) => {
    try {
      if (req.params.id === req.user._id.toString() && req.body.role !== 'admin') {
        return res.status(400).json({
          status: 'error',
          message: 'Administrators cannot demote themselves',
        });
      }

      const updated = await User.findByIdAndUpdate(
        req.params.id,
        { $set: { role: req.body.role } },
        { new: true, runValidators: true }
      );
      if (!updated) {
        return res.status(404).json({ status: 'error', message: 'User not found' });
      }

      res.json({ user: sanitizeUser(updated) });
    } catch (error) {
      next(error);
    }
  }
);

router.patch(
  '/:id/status',
  requireAuth,
  requireRole('admin'),
  [
    param('id').isMongoId().withMessage('Valid user ID is required'),
    body('status')
      .isIn(['active', 'suspended'])
      .withMessage('Status must be active or suspended'),
  ],
  handleValidation,
  async (req, res, next) => {
    try {
      if (req.params.id === req.user._id.toString() && req.body.status === 'suspended') {
        return res.status(400).json({
          status: 'error',
          message: 'Administrators cannot suspend themselves',
        });
      }

      const updated = await User.findByIdAndUpdate(
        req.params.id,
        { $set: { status: req.body.status } },
        { new: true, runValidators: true }
      );
      if (!updated) {
        return res.status(404).json({ status: 'error', message: 'User not found' });
      }

      await Notification.create({
        recipient: updated._id,
        type: 'account_status',
        message:
          req.body.status === 'suspended'
            ? 'Your account has been suspended by an administrator.'
            : 'Your account has been reactivated by an administrator.',
      });

      res.json({ user: sanitizeUser(updated) });
    } catch (error) {
      next(error);
    }
  }
);

router.get('/:username', async (req, res, next) => {
  try {
    const user = await User.findOne({
      username: new RegExp(`^${escapeRegex(req.params.username)}$`, 'i'),
    })
      .select('username role bio avatarUrl isVerified createdAt')
      .lean();

    if (!user) {
      return res.status(404).json({ status: 'error', message: 'User not found' });
    }

    const [articleCount, statusCounts, recentEdits] = await Promise.all([
      Game.countDocuments({ author: user._id, archived: { $ne: true } }),
      Revision.aggregate([
        { $match: { editor: user._id } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      Revision.find({ editor: user._id })
        .sort({ createdAt: -1 })
        .limit(15)
        .select('revisionNumber editSummary status rejectReason createdAt article')
        .populate('article', 'slug title archived')
        .lean(),
    ]);

    const statusMap = new Map(statusCounts.map((entry) => [entry._id, entry.count]));

    res.json({
      profile: {
        username: user.username,
        role: user.role,
        bio: user.bio || '',
        avatarUrl: user.avatarUrl || '',
        isVerified: Boolean(user.isVerified),
        createdAt: user.createdAt,
      },
      stats: {
        articleCount,
        approvedRevisions: statusMap.get('approved') || 0,
        pendingRevisions: statusMap.get('pending') || 0,
        rejectedRevisions: statusMap.get('rejected') || 0,
      },
      recentEdits: recentEdits.filter((edit) => edit.article && !edit.article.archived),
    });
  } catch (error) {
    next(error);
  }
});

export default router;
