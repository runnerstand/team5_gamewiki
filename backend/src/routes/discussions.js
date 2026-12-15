import crypto from 'crypto';
import bcrypt from 'bcrypt';
import express from 'express';
import { body, param } from 'express-validator';
import jwt from 'jsonwebtoken';
import Discussion from '../models/Discussion.js';
import Game from '../models/Game.js';
import GuestVerification from '../models/GuestVerification.js';
import Team from '../models/Team.js';
import User from '../models/User.js';
import { optionalAuth, requireAuth } from '../middleware/auth.js';
import { handleValidation } from '../middleware/validate.js';
import {
  isOtpPreviewAllowed,
  sendGuestTalkOtp,
  sendReplyNotificationEmail,
} from '../utils/mailer.js';

const router = express.Router();

function getJwtSecret() {
  return process.env.JWT_SECRET || 'replace_with_secret';
}

function signGuestTalkToken({ email, name }) {
  return jwt.sign(
    { purpose: 'guest_talk', guestEmail: email, guestName: name },
    getJwtSecret(),
    { expiresIn: '2h' }
  );
}

function verifyGuestTalkToken(token) {
  if (!token || typeof token !== 'string') {
    return null;
  }

  try {
    const payload = jwt.verify(token, getJwtSecret());
    if (
      payload &&
      payload.purpose === 'guest_talk' &&
      typeof payload.guestEmail === 'string' &&
      typeof payload.guestName === 'string' &&
      !payload.sub
    ) {
      return {
        guestEmail: payload.guestEmail,
        guestName: payload.guestName,
      };
    }
    return null;
  } catch {
    return null;
  }
}

function serializeDiscussion(doc) {
  if (!doc) {
    return doc;
  }

  const serialized = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
  delete serialized.guestEmail;
  serialized.isGuest = !serialized.author;

  if (Array.isArray(serialized.replies)) {
    serialized.replies = serialized.replies.map((reply) => {
      const serializedReply =
        reply && typeof reply.toObject === 'function' ? reply.toObject() : { ...reply };
      delete serializedReply.guestEmail;
      serializedReply.isGuest = !serializedReply.author;
      return serializedReply;
    });
  }

  return serialized;
}

function populateDiscussion(query) {
  return query
    .populate('author', 'username role')
    .populate('article', 'slug title archived')
    .populate('team', 'slug name lead')
    .populate('replies.author', 'username role');
}

router.get('/', optionalAuth, async (req, res, next) => {
  try {
    const articleSlug = String(req.query.articleSlug || '').trim().toLowerCase();
    const teamSlug = String(req.query.teamSlug || '').trim().toLowerCase();
    const scope = String(req.query.scope || '').trim().toLowerCase();

    if (articleSlug && teamSlug) {
      return res
        .status(400)
        .json({ status: 'error', message: 'Specify either articleSlug or teamSlug, not both' });
    }

    const filter = {};
    let applyDefaultLimit = false;

    const isAdmin = req.user?.role === 'admin';

    if (articleSlug) {
      const game = await Game.findOne({ slug: articleSlug }).select('_id archived').lean();
      if (!game || (game.archived && !isAdmin)) {
        return res.status(404).json({ status: 'error', message: 'Article not found' });
      }
      filter.article = game._id;
      filter.team = null;
    } else if (teamSlug) {
      const team = await Team.findOne({ slug: teamSlug }).select('_id').lean();
      if (!team) {
        return res.status(404).json({ status: 'error', message: 'Team not found' });
      }
      filter.team = team._id;
      filter.article = null;
    } else if (scope === 'community') {
      filter.article = null;
      filter.team = null;
    } else if (scope === 'articles') {
      filter.article = { $ne: null };
      applyDefaultLimit = true;
    } else {
      applyDefaultLimit = true;
    }

    const query = Discussion.find(filter).sort({ pinned: -1, createdAt: -1 });
    const discussions = await populateDiscussion(query);
    const filtered = discussions.filter((item) => {
      if (scope === 'articles') {
        if (!item.article) {
          return false;
        }
        return isAdmin || !item.article.archived;
      }
      if (!articleSlug && !teamSlug && scope !== 'community') {
        if (item.populated('article') && !item.article) {
          return false;
        }
        if (item.article && item.article.archived && !isAdmin) {
          return false;
        }
      }
      return true;
    });

    const results = applyDefaultLimit ? filtered.slice(0, 50) : filtered;
    res.json(results.map(serializeDiscussion));
  } catch (error) {
    next(error);
  }
});

router.post(
  '/guest/request-code',
  [
    body('name')
      .isString()
      .trim()
      .isLength({ min: 2, max: 40 })
      .withMessage('Name must be between 2 and 40 characters'),
    body('email').isString().trim().toLowerCase().isEmail().withMessage('Valid email is required'),
  ],
  handleValidation,
  async (req, res, next) => {
    try {
      const { name, email } = req.body;
      const existing = await GuestVerification.findOne({ email });

      if (existing && existing.lastSentAt && Date.now() - existing.lastSentAt.getTime() < 60 * 1000) {
        return res.status(429).json({
          status: 'error',
          message: 'Please wait 60 seconds before requesting another verification code',
        });
      }

      const code = String(crypto.randomInt(100000, 1000000));
      const codeHash = await bcrypt.hash(code, 10);
      const now = new Date();
      const expiresAt = new Date(now.getTime() + 10 * 60 * 1000);

      await GuestVerification.findOneAndUpdate(
        { email },
        {
          email,
          guestName: name,
          codeHash,
          expiresAt,
          lastSentAt: now,
          failedAttempts: 0,
        },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      );

      const mail = await sendGuestTalkOtp(email, name, code);

      res.status(200).json({
        status: 'ok',
        message: 'Verification code sent',
        ...(isOtpPreviewAllowed() && mail.delivery === 'console' && mail.previewCode
          ? { devPreviewCode: mail.previewCode }
          : {}),
      });
    } catch (error) {
      next(error);
    }
  }
);

router.post(
  '/guest/verify-code',
  [
    body('email').isString().trim().toLowerCase().isEmail().withMessage('Valid email is required'),
    body('code')
      .isString()
      .trim()
      .matches(/^\d{6}$/)
      .withMessage('Verification code must be 6 digits'),
  ],
  handleValidation,
  async (req, res, next) => {
    try {
      const { email, code } = req.body;
      const record = await GuestVerification.findOne({ email });

      if (!record || record.expiresAt.getTime() <= Date.now()) {
        return res
          .status(400)
          .json({ status: 'error', message: 'Verification code expired or not found' });
      }

      if ((record.failedAttempts || 0) >= 5) {
        return res.status(429).json({
          status: 'error',
          message: 'Too many failed attempts. Please request a new code.',
        });
      }

      const isValid = await bcrypt.compare(code, record.codeHash);
      if (!isValid) {
        record.failedAttempts = (record.failedAttempts || 0) + 1;
        await record.save();
        return res.status(400).json({ status: 'error', message: 'Invalid verification code' });
      }

      const guestEmail = record.email;
      const guestName = record.guestName;
      await record.deleteOne();

      const guestToken = signGuestTalkToken({ email: guestEmail, name: guestName });
      res.status(200).json({
        guestToken,
        guest: {
          name: guestName,
          email: guestEmail,
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

router.post(
  '/',
  optionalAuth,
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
    body('teamSlug').optional().isString().trim(),
    body('notifyOnReply').optional().isBoolean().withMessage('notifyOnReply must be a boolean'),
  ],
  handleValidation,
  async (req, res, next) => {
    try {
      const articleSlug = String(req.body.articleSlug || '').trim().toLowerCase();
      const teamSlug = String(req.body.teamSlug || '').trim().toLowerCase();

      let guest = null;

      if (req.user) {
        if (!req.user.isVerified) {
          return res.status(403).json({
            status: 'error',
            message: 'Email verification required to participate in discussions',
          });
        }
      } else {
        const rawToken = req.headers['x-guest-token'];
        guest = verifyGuestTalkToken(Array.isArray(rawToken) ? rawToken[0] : rawToken);
        if (!guest) {
          return res.status(401).json({
            status: 'error',
            message: 'Authentication or guest email verification required',
          });
        }
        if (!articleSlug || teamSlug) {
          return res.status(403).json({
            status: 'error',
            message: 'Guests can only post on article Talk pages',
          });
        }
      }

      if (articleSlug && teamSlug) {
        return res
          .status(400)
          .json({ status: 'error', message: 'Specify either articleSlug or teamSlug, not both' });
      }

      let game = null;
      let team = null;

      if (articleSlug) {
        game = await Game.findOne({ slug: articleSlug, archived: { $ne: true } })
          .select('_id')
          .lean();
        if (!game) {
          return res.status(404).json({ status: 'error', message: 'Article not found' });
        }
      } else if (teamSlug) {
        team = await Team.findOne({ slug: teamSlug }).select('_id').lean();
        if (!team) {
          return res.status(404).json({ status: 'error', message: 'Team not found' });
        }
      }

      const created = await Discussion.create({
        article: game ? game._id : null,
        team: team ? team._id : null,
        author: req.user ? req.user._id : null,
        guestName: guest ? guest.guestName : '',
        guestEmail: guest ? guest.guestEmail : '',
        notifyOnReply: Boolean(req.body.notifyOnReply),
        title: req.body.title,
        body: req.body.body,
      });

      const populated = await populateDiscussion(Discussion.findById(created._id));
      res.status(201).json(serializeDiscussion(populated));
    } catch (error) {
      next(error);
    }
  }
);

router.post(
  '/:id/replies',
  optionalAuth,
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
      let guest = null;

      if (req.user) {
        if (!req.user.isVerified) {
          return res.status(403).json({
            status: 'error',
            message: 'Email verification required to participate in discussions',
          });
        }
      } else {
        const rawToken = req.headers['x-guest-token'];
        guest = verifyGuestTalkToken(Array.isArray(rawToken) ? rawToken[0] : rawToken);
        if (!guest) {
          return res.status(401).json({
            status: 'error',
            message: 'Authentication or guest email verification required',
          });
        }
      }

      const discussion = await Discussion.findById(req.params.id);
      if (!discussion) {
        return res.status(404).json({ status: 'error', message: 'Discussion not found' });
      }

      if (guest && !discussion.article) {
        return res.status(403).json({
          status: 'error',
          message: 'Guests can only reply on article Talk pages',
        });
      }

      let game = null;
      if (discussion.article) {
        game = await Game.findOne({ _id: discussion.article, archived: { $ne: true } })
          .select('_id slug title')
          .lean();
        if (!game) {
          return res.status(404).json({ status: 'error', message: 'Article not found' });
        }
      }

      discussion.replies.push({
        author: req.user ? req.user._id : null,
        guestName: guest ? guest.guestName : '',
        guestEmail: guest ? guest.guestEmail : '',
        body: req.body.body,
      });
      await discussion.save();

      if (discussion.notifyOnReply) {
        let recipientEmail = '';
        let recipientName = '';

        if (discussion.author) {
          const starter = await User.findById(discussion.author).select('email username').lean();
          if (starter && starter.email) {
            recipientEmail = starter.email;
            recipientName = starter.username || 'User';
          }
        } else if (discussion.guestEmail) {
          recipientEmail = discussion.guestEmail;
          recipientName = discussion.guestName || 'Guest';
        }

        const replierEmail = req.user ? req.user.email : guest ? guest.guestEmail : '';
        const replierName = req.user ? req.user.username : guest ? guest.guestName : 'Guest';

        const isSameUser =
          Boolean(req.user && discussion.author) &&
          String(discussion.author) === String(req.user._id);
        const isSameEmail =
          Boolean(replierEmail && recipientEmail) &&
          replierEmail.toLowerCase() === recipientEmail.toLowerCase();

        if (recipientEmail && !isSameUser && !isSameEmail) {
          try {
            await sendReplyNotificationEmail({
              to: recipientEmail,
              recipientName,
              articleTitle: game?.title || 'GameVault Article',
              articleSlug: game?.slug || '',
              threadTitle: discussion.title,
              replierName,
              replyBody: req.body.body,
            });
          } catch (mailError) {
            console.warn(
              'Failed to send reply notification email:',
              mailError?.message || mailError
            );
          }
        }
      }

      const populated = await populateDiscussion(Discussion.findById(discussion._id));
      res.status(201).json(serializeDiscussion(populated));
    } catch (error) {
      next(error);
    }
  }
);

router.patch(
  '/:id/pin',
  requireAuth,
  [param('id').isMongoId().withMessage('Valid discussion ID is required')],
  handleValidation,
  async (req, res, next) => {
    try {
      const discussion = await Discussion.findById(req.params.id);
      if (!discussion) {
        return res.status(404).json({ status: 'error', message: 'Discussion not found' });
      }

      let isAllowed = false;
      if (discussion.team) {
        const team = await Team.findById(discussion.team).select('lead').lean();
        isAllowed =
          req.user.role === 'admin' ||
          Boolean(team && team.lead.toString() === req.user._id.toString());
      } else {
        isAllowed = req.user.role === 'admin';
      }

      if (!isAllowed) {
        return res.status(403).json({ status: 'error', message: 'Insufficient permissions' });
      }

      discussion.pinned = !discussion.pinned;
      await discussion.save();

      const populated = await populateDiscussion(Discussion.findById(discussion._id));
      res.status(200).json(serializeDiscussion(populated));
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
        req.user.role === 'admin' ||
        Boolean(discussion.author && discussion.author.toString() === req.user._id.toString());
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
