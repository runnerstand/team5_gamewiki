import express from 'express';
import { body, param } from 'express-validator';
import Discussion from '../models/Discussion.js';
import Game from '../models/Game.js';
import { requireAuth, requireRole, requireVerified } from '../middleware/auth.js';
import { handleValidation } from '../middleware/validate.js';

const router = express.Router();

function populateDiscussion(query) {
  return query
    .populate('author', 'username role')
    .populate('article', 'slug title')
    .populate('replies.author', 'username role');
}

router.get('/', async (req, res, next) => {
  try {
    const articleSlug = String(req.query.articleSlug || '').trim().toLowerCase();
    const scope = String(req.query.scope || '').trim().toLowerCase();

    const filter = {};
    let applyDefaultLimit = false;

    if (articleSlug) {
      const game = await Game.findOne({ slug: articleSlug }).select('_id').lean();
      if (!game) {
        return res.status(404).json({ status: 'error', message: 'Article not found' });
      }
      filter.article = game._id;
    } else if (scope === 'community') {
      filter.article = null;
    } else if (scope === 'articles') {
      filter.article = { $ne: null };
      applyDefaultLimit = true;
    } else {
      applyDefaultLimit = true;
    }

    const query = Discussion.find(filter).sort({ pinned: -1, createdAt: -1 });
    if (applyDefaultLimit) {
      query.limit(50);
    }

    const discussions = await populateDiscussion(query);
    res.json(discussions);
  } catch (error) {
    next(error);
  }
});

router.post(
  '/',
  requireAuth,
  requireVerified,
  [
    body('title')
      .isString()
      .trim()
      .isLength({ min: 1, max: 140 })
      .withMessage('Title must be between 1 and 140 characters'),
    body('body')
      .isString()
      .trim()
      .isLength({ min: 1, max: 2000 })
      .withMessage('Body must be between 1 and 2000 characters'),
    body('articleSlug').optional().isString().trim(),
  ],
  handleValidation,
  async (req, res, next) => {
    try {
      const articleSlug = String(req.body.articleSlug || '').trim().toLowerCase();
      let game = null;

      if (articleSlug) {
        game = await Game.findOne({ slug: articleSlug, archived: { $ne: true } })
          .select('_id')
          .lean();
        if (!game) {
          return res.status(404).json({ status: 'error', message: 'Article not found' });
        }
      }

      const created = await Discussion.create({
        article: game ? game._id : null,
        author: req.user._id,
        title: req.body.title,
        body: req.body.body,
      });

      const populated = await populateDiscussion(Discussion.findById(created._id));
      res.status(201).json(populated);
    } catch (error) {
      next(error);
    }
  }
);

router.post(
  '/:id/replies',
  requireAuth,
  requireVerified,
  [
    param('id').isMongoId().withMessage('Valid discussion ID is required'),
    body('body')
      .isString()
      .trim()
      .isLength({ min: 1, max: 1000 })
      .withMessage('Reply body must be between 1 and 1000 characters'),
  ],
  handleValidation,
  async (req, res, next) => {
    try {
      const discussion = await Discussion.findById(req.params.id);
      if (!discussion) {
        return res.status(404).json({ status: 'error', message: 'Discussion not found' });
      }

      discussion.replies.push({
        author: req.user._id,
        body: req.body.body,
      });
      await discussion.save();

      const populated = await populateDiscussion(Discussion.findById(discussion._id));
      res.status(201).json(populated);
    } catch (error) {
      next(error);
    }
  }
);

router.patch(
  '/:id/pin',
  requireAuth,
  requireRole('admin'),
  [param('id').isMongoId().withMessage('Valid discussion ID is required')],
  handleValidation,
  async (req, res, next) => {
    try {
      const discussion = await Discussion.findById(req.params.id);
      if (!discussion) {
        return res.status(404).json({ status: 'error', message: 'Discussion not found' });
      }

      discussion.pinned = !discussion.pinned;
      await discussion.save();

      const populated = await populateDiscussion(Discussion.findById(discussion._id));
      res.status(200).json(populated);
    } catch (error) {
      next(error);
    }
  }
);

router.delete(
  '/:id',
  requireAuth,
  [param('id').isMongoId().withMessage('Valid discussion ID is required')],
  handleValidation,
  async (req, res, next) => {
    try {
      const discussion = await Discussion.findById(req.params.id);
      if (!discussion) {
        return res.status(404).json({ status: 'error', message: 'Discussion not found' });
      }

      const isAllowed =
        req.user.role === 'admin' || discussion.author.toString() === req.user._id.toString();
      if (!isAllowed) {
        return res.status(403).json({ status: 'error', message: 'Insufficient permissions' });
      }

      await discussion.deleteOne();
      res.status(200).json({ status: 'ok', message: 'Discussion deleted' });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
