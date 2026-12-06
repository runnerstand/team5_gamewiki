import express from 'express';
import { body } from 'express-validator';
import Team from '../models/Team.js';
import Game from '../models/Game.js';
import Revision from '../models/Revision.js';
import User from '../models/User.js';
import Notification from '../models/Notification.js';
import { optionalAuth, requireAuth, requireRole, requireVerified } from '../middleware/auth.js';
import { handleValidation } from '../middleware/validate.js';
import { slugify } from '../utils/wikilinks.js';

const router = express.Router();

const TEAM_PENDING_ARTICLE_FIELDS =
  'title slug version subtitle summary content coverImage coverCaption developer publisher director composer engine modes releaseYear platforms genre hasSpoilers editorialTeam';

function populateTeam(teamId) {
  return Team.findById(teamId)
    .populate('lead', 'username role')
    .populate('members', 'username role');
}

function getIdString(ref) {
  if (!ref) {
    return '';
  }
  return (ref._id || ref).toString();
}

function isTeamReviewer(team, user) {
  if (!user) {
    return false;
  }
  if (user.role === 'admin') {
    return true;
  }
  const userId = user._id.toString();
  if (getIdString(team.lead) === userId) {
    return true;
  }
  return (team.members || []).some((member) => getIdString(member) === userId);
}

router.get('/', async (req, res, next) => {
  try {
    const [teams, articleCounts] = await Promise.all([
      Team.find()
        .sort({ name: 1 })
        .populate('lead', 'username role')
        .populate('members', 'username role'),
      Game.aggregate([
        { $match: { archived: { $ne: true }, editorialTeam: { $ne: null } } },
        { $group: { _id: '$editorialTeam', count: { $sum: 1 } } },
      ]),
    ]);

    const countMap = new Map(
      articleCounts
        .filter((entry) => entry._id)
        .map((entry) => [entry._id.toString(), entry.count])
    );

    res.json(
      teams.map((team) => ({
        ...team.toObject(),
        articleCount: countMap.get(team._id.toString()) || 0,
      }))
    );
  } catch (error) {
    next(error);
  }
});

router.get('/:slug', optionalAuth, async (req, res, next) => {
  try {
    const slug = String(req.params.slug || '').toLowerCase();
    const team = await Team.findOne({ slug })
      .populate('lead', 'username role')
      .populate('members', 'username role');

    if (!team) {
      return res.status(404).json({ status: 'error', message: 'Team not found' });
    }

    const articles = await Game.find({
      editorialTeam: team._id,
      archived: { $ne: true },
    })
      .populate('genre', 'name slug')
      .sort({ title: 1 });

    const canReview = isTeamReviewer(team, req.user);
    let pendingRevisions = [];

    if (canReview && articles.length > 0) {
      const articleIds = articles.map((article) => article._id);
      pendingRevisions = await Revision.find({
        article: { $in: articleIds },
        status: 'pending_team',
      })
        .sort({ createdAt: 1 })
        .populate({
          path: 'article',
          select: TEAM_PENDING_ARTICLE_FIELDS,
          populate: { path: 'genre', select: 'name slug' },
        })
        .populate('editor', 'username role')
        .populate('genre', 'name slug');
    }

    res.json({
      team,
      articles,
      pendingRevisions,
      canReview,
    });
  } catch (error) {
    next(error);
  }
});

router.post(
  '/',
  requireAuth,
  requireRole('admin'),
  [
    body('name')
      .isString()
      .trim()
      .isLength({ min: 1, max: 80 })
      .withMessage('Team name is required and must be at most 80 characters'),
    body('slug').optional().isString().trim(),
    body('description')
      .optional()
      .isString()
      .trim()
      .isLength({ max: 300 })
      .withMessage('Description must be at most 300 characters'),
    body('lead').isMongoId().withMessage('Valid lead user ID is required'),
    body('members').optional().isArray().withMessage('Members must be an array'),
    body('members.*').isMongoId().withMessage('Each member must be a valid user ID'),
  ],
  handleValidation,
  async (req, res, next) => {
    try {
      const slug = slugify(req.body.slug || req.body.name);
      if (!slug) {
        return res.status(400).json({ status: 'error', message: 'Valid team name or slug is required' });
      }

      const existing = await Team.exists({ $or: [{ slug }, { name: req.body.name }] });
      if (existing) {
        return res.status(409).json({ status: 'error', message: 'Team name or slug already exists' });
      }

      const leadExists = await User.exists({ _id: req.body.lead });
      if (!leadExists) {
        return res.status(400).json({ status: 'error', message: 'Lead user does not exist' });
      }

      const memberIds = Array.from(
        new Set([String(req.body.lead), ...(req.body.members || []).map(String)])
      );
      const validMembersCount = await User.countDocuments({ _id: { $in: memberIds } });
      if (validMembersCount !== memberIds.length) {
        return res.status(400).json({
          status: 'error',
          message: 'One or more member user IDs do not exist',
        });
      }

      const team = await Team.create({
        name: req.body.name,
        slug,
        description: req.body.description || '',
        lead: req.body.lead,
        members: memberIds,
      });

      const populated = await populateTeam(team._id);
      res.status(201).json(populated);
    } catch (error) {
      next(error);
    }
  }
);

router.patch(
  '/:slug',
  requireAuth,
  requireVerified,
  [
    body('description')
      .optional()
      .isString()
      .trim()
      .isLength({ max: 300 })
      .withMessage('Description must be at most 300 characters'),
    body('lead').optional().isMongoId().withMessage('Valid lead user ID is required'),
    body('members').optional().isArray().withMessage('Members must be an array'),
    body('members.*').isMongoId().withMessage('Each member must be a valid user ID'),
    body('addMemberId').optional().isMongoId().withMessage('Valid member user ID is required'),
    body('removeMemberId').optional().isMongoId().withMessage('Valid member user ID is required'),
  ],
  handleValidation,
  async (req, res, next) => {
    try {
      const slug = String(req.params.slug || '').toLowerCase();
      const team = await Team.findOne({ slug });
      if (!team) {
        return res.status(404).json({ status: 'error', message: 'Team not found' });
      }

      const actorId = req.user._id.toString();
      const isAuthorized = req.user.role === 'admin' || team.lead.toString() === actorId;
      if (!isAuthorized) {
        return res.status(403).json({ status: 'error', message: 'Insufficient permissions' });
      }

      const oldMemberIds = new Set(team.members.map((member) => member.toString()));

      if (req.body.description !== undefined) {
        team.description = req.body.description;
      }

      if (req.body.lead !== undefined) {
        if (req.user.role !== 'admin') {
          return res.status(403).json({
            status: 'error',
            message: 'Only administrators can reassign the team lead',
          });
        }
        const leadExists = await User.exists({ _id: req.body.lead });
        if (!leadExists) {
          return res.status(400).json({ status: 'error', message: 'Lead user does not exist' });
        }
        team.lead = req.body.lead;
      }

      let nextMemberIds = new Set(team.members.map((member) => member.toString()));
      if (req.body.members !== undefined) {
        nextMemberIds = new Set(req.body.members.map(String));
      }
      if (req.body.addMemberId !== undefined) {
        nextMemberIds.add(String(req.body.addMemberId));
      }
      if (req.body.removeMemberId !== undefined) {
        nextMemberIds.delete(String(req.body.removeMemberId));
      }

      nextMemberIds.add(team.lead.toString());

      const nextMemberList = Array.from(nextMemberIds);
      const validMembersCount = await User.countDocuments({ _id: { $in: nextMemberList } });
      if (validMembersCount !== nextMemberList.length) {
        return res.status(400).json({
          status: 'error',
          message: 'One or more member user IDs do not exist',
        });
      }

      team.members = nextMemberList;
      await team.save();

      const notifications = [];
      for (const memberId of nextMemberIds) {
        if (!oldMemberIds.has(memberId) && memberId !== actorId) {
          notifications.push({
            recipient: memberId,
            type: 'team_membership',
            message: `You were added to editorial team ${team.name}.`.slice(0, 400),
          });
        }
      }
      for (const memberId of oldMemberIds) {
        if (!nextMemberIds.has(memberId) && memberId !== actorId) {
          notifications.push({
            recipient: memberId,
            type: 'team_membership',
            message: `You were removed from editorial team ${team.name}.`.slice(0, 400),
          });
        }
      }

      if (notifications.length > 0) {
        await Notification.insertMany(notifications);
      }

      const populated = await populateTeam(team._id);
      res.status(200).json(populated);
    } catch (error) {
      next(error);
    }
  }
);

router.post('/:slug/join', requireAuth, requireVerified, async (req, res, next) => {
  try {
    const slug = String(req.params.slug || '').toLowerCase();
    const team = await Team.findOne({ slug });
    if (!team) {
      return res.status(404).json({ status: 'error', message: 'Team not found' });
    }

    const userId = req.user._id.toString();
    const alreadyMember = team.members.some((member) => member.toString() === userId);
    if (!alreadyMember) {
      team.members.push(req.user._id);
      await team.save();
    }

    const populated = await populateTeam(team._id);
    res.status(200).json(populated);
  } catch (error) {
    next(error);
  }
});

router.post('/:slug/leave', requireAuth, requireVerified, async (req, res, next) => {
  try {
    const slug = String(req.params.slug || '').toLowerCase();
    const team = await Team.findOne({ slug });
    if (!team) {
      return res.status(404).json({ status: 'error', message: 'Team not found' });
    }

    const userId = req.user._id.toString();
    if (team.lead.toString() === userId) {
      return res.status(400).json({
        status: 'error',
        message: 'Team lead cannot leave without an administrator reassigning the lead',
      });
    }

    team.members = team.members.filter((member) => member.toString() !== userId);
    await team.save();

    const populated = await populateTeam(team._id);
    res.status(200).json(populated);
  } catch (error) {
    next(error);
  }
});

export default router;
