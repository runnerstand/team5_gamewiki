import express from 'express';
import mongoose from 'mongoose';
import { body, param } from 'express-validator';
import NewsItem from '../models/NewsItem.js';
import Game from '../models/Game.js';
import { optionalAuth, requireAuth, requireRole } from '../middleware/auth.js';
import { handleValidation } from '../middleware/validate.js';

const router = express.Router();

const NEWS_CATEGORIES = ['release', 'update', 'milestone', 'industry'];

function populateNewsItem(query) {
  return query.populate('relatedGame', 'title slug archived').populate('author', 'username');
}

router.get('/', optionalAuth, async (req, res, next) => {
  try {
    const isAdmin = req.user?.role === 'admin';
    const query = NewsItem.find().sort({ publishedAt: -1, createdAt: -1 });
    if (!(isAdmin && req.query.all === 'true')) {
      query.limit(6);
    }

    const items = await populateNewsItem(query);
    const serialized = items.map((item) => {
      const obj = item.toObject();
      if (!isAdmin && obj.relatedGame?.archived) {
        obj.relatedGame = null;
      }
      return obj;
    });

    res.json(serialized);
  } catch (error) {
    next(error);
  }
});

router.post(
  '/',
  requireAuth,
  requireRole('admin'),
  [
    body('title')
      .isString()
      .trim()
      .isLength({ min: 1, max: 160 })
      .withMessage('Title must be between 1 and 160 characters'),
    body('summary')
      .isString()
      .trim()
      .isLength({ min: 1, max: 400 })
      .withMessage('Summary must be between 1 and 400 characters'),
    body('category')
      .optional()
      .isIn(NEWS_CATEGORIES)
      .withMessage('Category must be release, update, milestone, or industry'),
    body('relatedGame')
      .optional({ values: 'falsy' })
      .custom((value) => mongoose.Types.ObjectId.isValid(value))
      .withMessage('Related game must be a valid game ID'),
    body('publishedAt')
      .optional({ values: 'falsy' })
      .isISO8601()
      .withMessage('Published date must be a valid ISO8601 date'),
  ],
  handleValidation,
  async (req, res, next) => {
    try {
      const relatedGameId = req.body.relatedGame ? String(req.body.relatedGame).trim() : null;
      if (relatedGameId) {
        const gameExists = await Game.exists({ _id: relatedGameId });
        if (!gameExists) {
          return res.status(400).json({
            status: 'error',
            message: 'Related game does not exist',
          });
        }
      }

      const payload = {
        title: req.body.title,
        summary: req.body.summary,
        category: req.body.category || 'industry',
        relatedGame: relatedGameId || null,
        author: req.user._id,
      };
      if (req.body.publishedAt) {
        payload.publishedAt = new Date(req.body.publishedAt);
      }

      const created = await NewsItem.create(payload);
      const populated = await populateNewsItem(NewsItem.findById(created._id));
      res.status(201).json(populated);
    } catch (error) {
      next(error);
    }
  }
);

router.delete(
  '/:id',
  requireAuth,
  requireRole('admin'),
  [param('id').isMongoId().withMessage('Valid news item ID is required')],
  handleValidation,
  async (req, res, next) => {
    try {
      const deleted = await NewsItem.findByIdAndDelete(req.params.id);
      if (!deleted) {
        return res.status(404).json({ status: 'error', message: 'News item not found' });
      }
      res.status(200).json({ status: 'ok', message: 'News item deleted' });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
