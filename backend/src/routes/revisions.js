import express from 'express';
import { body, param } from 'express-validator';
import Game from '../models/Game.js';
import Revision, { pickSnapshot } from '../models/Revision.js';
import Notification from '../models/Notification.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { handleValidation } from '../middleware/validate.js';
import { applySnapshotToGame } from '../utils/articles.js';

const router = express.Router();

const PENDING_ARTICLE_FIELDS =
  'title slug version subtitle summary content coverImage coverCaption developer publisher director composer engine modes releaseYear platforms genre hasSpoilers';

router.get('/pending', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const pending = await Revision.find({ status: 'pending' })
      .sort({ createdAt: 1 })
      .populate('article', PENDING_ARTICLE_FIELDS)
      .populate('editor', 'username')
      .populate('genre', 'name slug');

    res.json(pending);
  } catch (error) {
    next(error);
  }
});

router.post(
  '/:id/approve',
  requireAuth,
  requireRole('admin'),
  [param('id').isMongoId().withMessage('Valid revision ID is required')],
  handleValidation,
  async (req, res, next) => {
    try {
      const revision = await Revision.findById(req.params.id);
      if (!revision) {
        return res.status(404).json({ status: 'error', message: 'Revision not found' });
      }
      if (revision.status !== 'pending') {
        return res.status(409).json({
          status: 'error',
          message: `Revision is already ${revision.status}`,
        });
      }

      const game = await Game.findById(revision.article);
      if (!game) {
        return res.status(404).json({ status: 'error', message: 'Article not found' });
      }

      const populatedGame = await applySnapshotToGame(
        game,
        pickSnapshot(revision),
        revision._id
      );

      revision.status = 'approved';
      revision.reviewedBy = req.user._id;
      await revision.save();

      await Notification.create({
        recipient: revision.editor,
        type: 'revision_approved',
        articleSlug: game.slug,
        articleTitle: game.title,
        revisionNumber: revision.revisionNumber,
        message: `Your revision #${revision.revisionNumber} on ${game.title} was approved and published.`.slice(
          0,
          400
        ),
      });

      res.status(200).json({ status: 'ok', game: populatedGame, revision });
    } catch (error) {
      next(error);
    }
  }
);

router.post(
  '/:id/reject',
  requireAuth,
  requireRole('admin'),
  [
    param('id').isMongoId().withMessage('Valid revision ID is required'),
    body('rejectReason')
      .isString()
      .trim()
      .isLength({ min: 1, max: 300 })
      .withMessage('Rejection reason is required and must be at most 300 characters'),
  ],
  handleValidation,
  async (req, res, next) => {
    try {
      const revision = await Revision.findById(req.params.id);
      if (!revision) {
        return res.status(404).json({ status: 'error', message: 'Revision not found' });
      }
      if (revision.status !== 'pending') {
        return res.status(409).json({
          status: 'error',
          message: `Revision is already ${revision.status}`,
        });
      }

      revision.status = 'rejected';
      revision.reviewedBy = req.user._id;
      revision.rejectReason = req.body.rejectReason;
      await revision.save();

      const article = await Game.findById(revision.article).select('slug title').lean();
      await Notification.create({
        recipient: revision.editor,
        type: 'revision_rejected',
        articleSlug: article?.slug || '',
        articleTitle: article?.title || 'Article',
        revisionNumber: revision.revisionNumber,
        message:
          `Your revision #${revision.revisionNumber} on ${article?.title || 'an article'} was rejected: ${revision.rejectReason}`.slice(
            0,
            400
          ),
      });

      res.status(200).json({ status: 'ok', revision });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
