import express from 'express';
import { body, param } from 'express-validator';
import User from '../models/User.js';
import Game from '../models/Game.js';
import Revision from '../models/Revision.js';
import Notification from '../models/Notification.js';
import Team from '../models/Team.js';
import Discussion from '../models/Discussion.js';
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

    const now = Date.now();

    res.json(
      users.map((u) => {
        const isLocked = Boolean(u.lockUntil && u.lockUntil.getTime() > now);
        return {
          ...sanitizeUser(u),
          revisionCount: countMap.get(u._id.toString()) || 0,
          isLocked,
          lockUntil: isLocked ? u.lockUntil : null,
        };
      })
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

router.get('/me/bookmarks', requireAuth, async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id).select('bookmarks').lean();
    const games = await Game.find({
      _id: { $in: user?.bookmarks || [] },
      archived: { $ne: true },
    })
      .select('slug title subtitle developer releaseYear genre editorialTeam')
      .populate('genre', 'name slug')
      .populate('editorialTeam', 'name slug')
      .sort({ title: 1 })
      .lean();

    res.status(200).json(games);
  } catch (error) {
    next(error);
  }
});

router.post('/me/bookmarks/:slug', requireAuth, async (req, res, next) => {
  try {
    const game = await Game.findOne({
      slug: String(req.params.slug || '').toLowerCase(),
      archived: { $ne: true },
    })
      .select('_id slug')
      .lean();

    if (!game) {
      return res.status(404).json({ status: 'error', message: 'Article not found' });
    }

    const gameId = game._id.toString();
    const alreadyBookmarked =
      Array.isArray(req.user.bookmarks) &&
      req.user.bookmarks.some((id) => id.toString() === gameId);

    if (alreadyBookmarked) {
      await User.updateOne({ _id: req.user._id }, { $pull: { bookmarks: game._id } });
      return res.status(200).json({ bookmarked: false });
    }

    await User.updateOne({ _id: req.user._id }, { $addToSet: { bookmarks: game._id } });
    return res.status(200).json({ bookmarked: true });
  } catch (error) {
    next(error);
  }
});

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

router.patch(
  '/:id/verify',
  requireAuth,
  requireRole('admin'),
  [param('id').isMongoId().withMessage('Valid user ID is required')],
  handleValidation,
  async (req, res, next) => {
    try {
      const updated = await User.findByIdAndUpdate(
        req.params.id,
        {
          $set: {
            isVerified: true,
            verificationCodeHash: '',
            verificationExpiresAt: null,
          },
        },
        { new: true, runValidators: true }
      );
      if (!updated) {
        return res.status(404).json({ status: 'error', message: 'User not found' });
      }

      await Notification.create({
        recipient: updated._id,
        type: 'account_status',
        message: 'Your email address has been verified by an administrator.',
      });

      res.status(200).json({ user: sanitizeUser(updated) });
    } catch (error) {
      next(error);
    }
  }
);

router.patch(
  '/:id/unlock',
  requireAuth,
  requireRole('admin'),
  [param('id').isMongoId().withMessage('Valid user ID is required')],
  handleValidation,
  async (req, res, next) => {
    try {
      const updated = await User.findByIdAndUpdate(
        req.params.id,
        {
          $set: {
            failedLoginAttempts: 0,
            lockUntil: null,
          },
        },
        { new: true, runValidators: true }
      );
      if (!updated) {
        return res.status(404).json({ status: 'error', message: 'User not found' });
      }

      res.status(200).json({
        user: {
          ...sanitizeUser(updated),
          isLocked: false,
          lockUntil: null,
        },
      });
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

    const [
      authoredGames,
      statusCounts,
      recentEdits,
      userTeams,
      authoredThreadsCount,
      replyCounts,
      approvedByArticle,
    ] = await Promise.all([
      Game.find({ author: user._id, archived: { $ne: true } })
        .select('slug title genre releaseYear developer createdAt')
        .populate('genre', 'name')
        .lean(),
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
      Team.find({ $or: [{ lead: user._id }, { members: user._id }] })
        .select('name slug lead')
        .sort({ name: 1 })
        .lean(),
      Discussion.countDocuments({ author: user._id }),
      Discussion.aggregate([
        { $match: { 'replies.author': user._id } },
        { $unwind: '$replies' },
        { $match: { 'replies.author': user._id } },
        { $count: 'count' },
      ]),
      Revision.aggregate([
        { $match: { editor: user._id, status: 'approved' } },
        {
          $group: {
            _id: '$article',
            approvedEditCount: { $sum: 1 },
            lastContributedAt: { $max: '$createdAt' },
          },
        },
      ]),
    ]);

    const statusMap = new Map(statusCounts.map((entry) => [entry._id, entry.count]));
    const pendingRevisions =
      (statusMap.get('pending_team') || 0) +
      (statusMap.get('pending_admin') || 0) +
      (statusMap.get('pending') || 0);

    const teams = userTeams.map((team) => ({
      _id: team._id,
      name: team.name,
      slug: team.slug,
      isLead: team.lead.toString() === user._id.toString(),
    }));

    const discussionCount = authoredThreadsCount + (replyCounts[0]?.count || 0);

    const authoredIdSet = new Set(authoredGames.map((game) => game._id.toString()));
    const approvedMap = new Map(
      approvedByArticle
        .filter((entry) => entry._id)
        .map((entry) => [entry._id.toString(), entry])
    );

    const extraArticleIds = approvedByArticle
      .map((entry) => entry._id)
      .filter((id) => id && !authoredIdSet.has(id.toString()));

    const extraGames =
      extraArticleIds.length > 0
        ? await Game.find({ _id: { $in: extraArticleIds }, archived: { $ne: true } })
            .select('slug title genre releaseYear developer createdAt')
            .populate('genre', 'name')
            .lean()
        : [];

    const allContributedGames = [...authoredGames, ...extraGames];
    const contributedArticles = allContributedGames
      .map((game) => {
        const gameId = game._id.toString();
        const isCreator = authoredIdSet.has(gameId);
        const revEntry = approvedMap.get(gameId);
        const approvedEditCount = revEntry ? revEntry.approvedEditCount : 0;
        let lastContributedAt = game.createdAt;
        if (revEntry?.lastContributedAt) {
          if (!isCreator || new Date(revEntry.lastContributedAt) > new Date(game.createdAt)) {
            lastContributedAt = revEntry.lastContributedAt;
          }
        }
        return {
          slug: game.slug,
          title: game.title,
          genreName: game.genre?.name || '',
          releaseYear: game.releaseYear,
          developer: game.developer,
          isCreator,
          approvedEditCount,
          lastContributedAt,
        };
      })
      .sort((a, b) => new Date(b.lastContributedAt) - new Date(a.lastContributedAt));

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
        articleCount: authoredGames.length,
        approvedRevisions: statusMap.get('approved') || 0,
        pendingRevisions,
        rejectedRevisions: statusMap.get('rejected') || 0,
        contributedArticleCount: contributedArticles.length,
        discussionCount,
      },
      teams,
      discussionCount,
      contributedArticles,
      recentEdits: recentEdits.filter((edit) => edit.article && !edit.article.archived),
    });
  } catch (error) {
    next(error);
  }
});

export default router;
