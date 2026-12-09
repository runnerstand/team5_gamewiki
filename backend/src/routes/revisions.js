import express from 'express';
import { body, param } from 'express-validator';
import Game from '../models/Game.js';
import Genre from '../models/Genre.js';
import Team from '../models/Team.js';
import Revision, { pickSnapshot } from '../models/Revision.js';
import Notification from '../models/Notification.js';
import { requireAuth, requireRole, requireVerified } from '../middleware/auth.js';
import { handleValidation } from '../middleware/validate.js';
import { applySnapshotToGame } from '../utils/articles.js';

const router = express.Router();

const PENDING_ARTICLE_FIELDS =
  'title slug version archived subtitle summary content coverImage coverCaption developer publisher director composer engine modes releaseYear platforms genre hasSpoilers editorialTeam';

function isTeamReviewer(team, user) {
  if (user.role === 'admin') {
    return true;
  }
  const userId = user._id.toString();
  if (team.lead.toString() === userId) {
    return true;
  }
  return (team.members || []).some((member) => member.toString() === userId);
}

async function loadPendingTeamReviewContext(revisionId, user) {
  const revision = await Revision.findById(revisionId);
  if (!revision) {
    return { error: { status: 404, message: 'Revision not found' } };
  }
  if (revision.status !== 'pending_team') {
    return {
      error: {
        status: 409,
        message: `Revision is not awaiting team peer review (current status: ${revision.status})`,
      },
    };
  }

  const game = await Game.findById(revision.article);
  if (!game || game.archived) {
    return { error: { status: 404, message: 'Article not found' } };
  }
  if (!game.editorialTeam) {
    return {
      error: { status: 409, message: 'Article does not have an assigned editorial team' },
    };
  }

  const team = await Team.findById(game.editorialTeam).lean();
  if (!team) {
    return {
      error: { status: 409, message: 'Assigned editorial team does not exist' },
    };
  }

  if (!isTeamReviewer(team, user)) {
    return {
      error: {
        status: 403,
        message: 'Only members of the assigned editorial team can review this edit',
      },
    };
  }

  if (revision.editor.toString() === user._id.toString()) {
    return { error: { status: 403, message: 'Cannot self-review your own edit' } };
  }

  return { revision, game, team };
}

router.get('/pending', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const pending = await Revision.find({ status: { $in: ['pending_admin', 'pending'] } })
      .sort({ createdAt: 1 })
      .populate({
        path: 'article',
        select: PENDING_ARTICLE_FIELDS,
        populate: [
          { path: 'editorialTeam', select: 'name slug' },
          { path: 'genre', select: 'name slug' },
        ],
      })
      .populate('editor', 'username')
      .populate('teamReviewedBy', 'username')
      .populate('genre', 'name slug');

    res.json(pending.filter((rev) => rev.article && !rev.article.archived));
  } catch (error) {
    next(error);
  }
});

router.post(
  '/:id/team-approve',
  requireAuth,
  requireVerified,
  [param('id').isMongoId().withMessage('Valid revision ID is required')],
  handleValidation,
  async (req, res, next) => {
    try {
      const { revision, game, error } = await loadPendingTeamReviewContext(req.params.id, req.user);
      if (error) {
        return res.status(error.status).json({ status: 'error', message: error.message });
      }

      revision.status = 'pending_admin';
      revision.teamReviewedBy = req.user._id;
      revision.teamReviewedAt = new Date();
      await revision.save();

      await Notification.create({
        recipient: revision.editor,
        type: 'team_forwarded',
        articleSlug: game.slug,
        articleTitle: game.title,
        revisionNumber: revision.revisionNumber,
        message: `Your revision #${revision.revisionNumber} on ${game.title} passed team peer review and was forwarded for admin verification.`.slice(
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

router.post(
  '/:id/team-reject',
  requireAuth,
  requireVerified,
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
      const { revision, game, error } = await loadPendingTeamReviewContext(req.params.id, req.user);
      if (error) {
        return res.status(error.status).json({ status: 'error', message: error.message });
      }

      revision.status = 'rejected';
      revision.reviewedBy = req.user._id;
      revision.teamReviewedAt = new Date();
      revision.rejectReason = req.body.rejectReason;
      await revision.save();

      await Notification.create({
        recipient: revision.editor,
        type: 'revision_rejected',
        articleSlug: game.slug,
        articleTitle: game.title,
        revisionNumber: revision.revisionNumber,
        message:
          `Your revision #${revision.revisionNumber} on ${game.title} was rejected during team peer review: ${revision.rejectReason}`.slice(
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
      if (!['pending_admin', 'pending'].includes(revision.status)) {
        return res.status(409).json({
          status: 'error',
          message: `Revision is already ${revision.status}`,
        });
      }

      const game = await Game.findById(revision.article);
      if (!game) {
        return res.status(404).json({ status: 'error', message: 'Article not found' });
      }
      if (game.archived) {
        return res.status(409).json({
          status: 'error',
          message: 'Cannot approve revisions on an archived article',
        });
      }

      const genreExists = await Genre.exists({ _id: revision.genre });
      if (!genreExists) {
        return res.status(409).json({
          status: 'error',
          message: 'Referenced genre no longer exists',
        });
      }

      const claimedRevision = await Revision.findOneAndUpdate(
        { _id: req.params.id, status: { $in: ['pending_admin', 'pending'] } },
        { $set: { status: 'approved', reviewedBy: req.user._id } },
        { new: true }
      );
      if (!claimedRevision) {
        return res.status(409).json({
          status: 'error',
          message: 'Revision has already been reviewed',
        });
      }

      const populatedGame = await applySnapshotToGame(
        game,
        pickSnapshot(claimedRevision),
        claimedRevision._id
      );

      await Notification.create({
        recipient: claimedRevision.editor,
        type: 'revision_approved',
        articleSlug: game.slug,
        articleTitle: game.title,
        revisionNumber: claimedRevision.revisionNumber,
        message: `Your revision #${claimedRevision.revisionNumber} on ${game.title} was approved and published.`.slice(
          0,
          400
        ),
      });

      res.status(200).json({ status: 'ok', game: populatedGame, revision: claimedRevision });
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
      if (!['pending_admin', 'pending'].includes(revision.status)) {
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
