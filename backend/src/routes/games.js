import express from 'express';
import mongoose from 'mongoose';
import { body, param } from 'express-validator';
import Game from '../models/Game.js';
import Genre from '../models/Genre.js';
import Team from '../models/Team.js';
import User from '../models/User.js';
import Discussion from '../models/Discussion.js';
import NewsItem from '../models/NewsItem.js';
import Notification from '../models/Notification.js';
import Revision, { pickSnapshot } from '../models/Revision.js';
import { optionalAuth, requireAuth, requireRole, requireVerified } from '../middleware/auth.js';
import { handleValidation } from '../middleware/validate.js';
import { extractWikiLinks, slugify } from '../utils/wikilinks.js';
import { applySnapshotToGame, populateGame } from '../utils/articles.js';

const router = express.Router();

const SORT_MAP = {
  year_desc: { releaseYear: -1, title: 1 },
  year_asc: { releaseYear: 1, title: 1 },
  title_asc: { title: 1 },
};

const EXACT_FILTER_FIELDS = {
  developer: 'developer',
  director: 'director',
  composer: 'composer',
  engine: 'engine',
  platform: 'platforms',
};

const ARTICLE_VALIDATORS = [
  body('title').isString().trim().notEmpty().withMessage('Title is required'),
  body('summary')
    .isString()
    .trim()
    .isLength({ min: 1, max: 500 })
    .withMessage('Summary is required and must be at most 500 characters'),
  body('content').isString().trim().notEmpty().withMessage('Content is required'),
  body('developer').isString().trim().notEmpty().withMessage('Developer is required'),
  body('releaseYear')
    .isInt({ min: 1950, max: 2100 })
    .withMessage('Release year must be between 1950 and 2100')
    .toInt(),
  body('genre').isMongoId().withMessage('Valid genre ID is required'),
  body('subtitle').optional().isString().trim(),
  body('publisher').optional().isString().trim(),
  body('director').optional().isString().trim(),
  body('composer').optional().isString().trim(),
  body('engine').optional().isString().trim(),
  body('modes').optional().isString().trim(),
  body('coverImage')
    .optional()
    .isString()
    .trim()
    .custom((value) => {
      if (!value) {
        return true;
      }
      if (/^\/uploads\/[a-zA-Z0-9_-]+\.(?:jpg|png)$/.test(value)) {
        return true;
      }
      let parsed;
      try {
        parsed = new URL(value);
      } catch {
        return false;
      }
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    })
    .withMessage('Cover image must be a valid http:// or https:// URL or uploaded image path'),
  body('coverCaption')
    .optional()
    .isString()
    .trim()
    .isLength({ max: 200 })
    .withMessage('Cover caption must be at most 200 characters'),
  body('platforms').optional().isArray().withMessage('Platforms must be an array'),
  body('platforms.*').isString().trim(),
  body('hasSpoilers').optional().isBoolean().toBoolean(),
];

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isHiddenFromUser(game, user) {
  return !game || (game.archived && user?.role !== 'admin');
}

function isTeamMember(team, userId) {
  if (!team) {
    return false;
  }
  return (
    team.lead.toString() === userId ||
    (team.members || []).some((member) => member.toString() === userId)
  );
}

function computeCanEdit(game, user) {
  if (!user || !user.isVerified) {
    return false;
  }
  if (user.role === 'admin') {
    return true;
  }
  if (game.editPolicy === 'admin_locked') {
    return false;
  }
  if (game.editPolicy === 'team_only') {
    if (!game.editorialTeam) {
      return false;
    }
    const userId = String(user._id);
    if (String(game.editorialTeam.lead || '') === userId) {
      return true;
    }
    return (
      Array.isArray(game.editorialTeam.members) &&
      game.editorialTeam.members.some((m) => String(m) === userId)
    );
  }
  return true;
}

function buildSnapshotPayload(bodyData) {
  return {
    title: bodyData.title,
    subtitle: bodyData.subtitle || '',
    summary: bodyData.summary,
    content: bodyData.content,
    coverImage: bodyData.coverImage || '',
    coverCaption: bodyData.coverCaption || '',
    developer: bodyData.developer,
    publisher: bodyData.publisher || '',
    director: bodyData.director || '',
    composer: bodyData.composer || '',
    engine: bodyData.engine || '',
    modes: bodyData.modes || '',
    releaseYear: bodyData.releaseYear,
    platforms: Array.isArray(bodyData.platforms) ? bodyData.platforms.filter(Boolean) : [],
    genre: bodyData.genre,
    hasSpoilers: Boolean(bodyData.hasSpoilers),
  };
}

async function getNextRevisionNumber(articleId) {
  const latest = await Revision.findOne({ article: articleId })
    .sort({ revisionNumber: -1 })
    .select('revisionNumber')
    .lean();
  return latest ? latest.revisionNumber + 1 : 1;
}

router.get('/', optionalAuth, async (req, res, next) => {
  try {
    const filter = {};
    const includeArchived =
      req.user?.role === 'admin' && req.query.includeArchived === 'true';
    if (!includeArchived) {
      filter.archived = { $ne: true };
    }

    const search = String(req.query.search || '').trim();
    if (search) {
      const regex = new RegExp(escapeRegex(search), 'i');
      filter.$or = [{ title: regex }, { developer: regex }];
    }

    const genreParam = String(req.query.genre || '').trim();
    if (genreParam && genreParam.toLowerCase() !== 'all') {
      const genreConditions = [
        { slug: genreParam.toLowerCase() },
        { name: new RegExp(`^${escapeRegex(genreParam)}$`, 'i') },
      ];
      if (mongoose.Types.ObjectId.isValid(genreParam)) {
        genreConditions.push({ _id: genreParam });
      }
      const matchedGenre = await Genre.findOne({ $or: genreConditions }).select('_id').lean();
      if (!matchedGenre) {
        return res.json([]);
      }
      filter.genre = matchedGenre._id;
    }

    for (const [paramName, fieldName] of Object.entries(EXACT_FILTER_FIELDS)) {
      const val = String(req.query[paramName] || '').trim();
      if (val) {
        filter[fieldName] = new RegExp(`^${escapeRegex(val)}$`, 'i');
      }
    }

    const sortSpec = SORT_MAP[req.query.sort] || SORT_MAP.year_desc;
    const games = await Game.find(filter)
      .populate('genre', 'name slug')
      .populate('author', 'username role')
      .populate('editorialTeam', 'name slug')
      .sort(sortSpec);

    res.json(games);
  } catch (error) {
    next(error);
  }
});

router.get('/:slug', optionalAuth, async (req, res, next) => {
  try {
    const game = await Game.findOne({ slug: req.params.slug })
      .populate('genre', 'name slug')
      .populate('author', 'username role')
      .populate('editorialTeam', 'name slug lead members')
      .populate('currentRevision');

    if (isHiddenFromUser(game, req.user)) {
      return res.status(404).json({ status: 'error', message: 'Article not found' });
    }

    const canEdit = computeCanEdit(game, req.user);

    const [backlinks, pendingTeamCount, pendingAdminCount, approvedRevisions] = await Promise.all([
      Game.find({
        archived: { $ne: true },
        links: game.slug,
        slug: { $ne: game.slug },
      })
        .select('slug title -_id')
        .sort({ title: 1 })
        .lean(),
      Revision.countDocuments({
        article: game._id,
        status: 'pending_team',
      }),
      Revision.countDocuments({
        article: game._id,
        status: { $in: ['pending_admin', 'pending'] },
      }),
      Revision.find({ article: game._id, status: 'approved' })
        .sort({ revisionNumber: 1, createdAt: 1 })
        .select('editor')
        .populate('editor', 'username role')
        .lean(),
    ]);

    const pendingCount = pendingTeamCount + pendingAdminCount;

    const contributorMap = new Map();
    if (game.author && game.author.username) {
      contributorMap.set(game.author._id.toString(), {
        username: game.author.username,
        role: game.author.role,
      });
    }
    for (const rev of approvedRevisions) {
      if (rev.editor && rev.editor.username) {
        const editorId = rev.editor._id.toString();
        if (!contributorMap.has(editorId)) {
          contributorMap.set(editorId, {
            username: rev.editor.username,
            role: rev.editor.role,
          });
        }
      }
    }

    const bookmarked = Boolean(
      req.user &&
        Array.isArray(req.user.bookmarks) &&
        req.user.bookmarks.some((id) => id.toString() === game._id.toString())
    );

    const gameObj = game.toObject();
    if (gameObj.editorialTeam) {
      gameObj.editorialTeam = {
        _id: gameObj.editorialTeam._id,
        name: gameObj.editorialTeam.name,
        slug: gameObj.editorialTeam.slug,
      };
    }

    res.json({
      ...gameObj,
      canEdit,
      backlinks,
      pendingCount,
      pendingTeamCount,
      pendingAdminCount,
      contributors: Array.from(contributorMap.values()),
      bookmarked,
    });
  } catch (error) {
    next(error);
  }
});

router.post('/:slug/translate', optionalAuth, async (req, res, next) => {
  try {
    const lang = String(req.body?.lang || req.query?.lang || 'vi').trim().toLowerCase();
    if (lang !== 'vi') {
      return res.status(400).json({
        status: 'error',
        message: 'Unsupported target language. Supported: vi.',
      });
    }

    const game = await Game.findOne({ slug: req.params.slug });
    if (isHiddenFromUser(game, req.user)) {
      return res.status(404).json({ status: 'error', message: 'Article not found' });
    }

    const existing = game.translations?.vi;
    if (existing && existing.content && existing.sourceVersion === game.version) {
      return res.status(200).json({
        lang: 'vi',
        cached: true,
        translation: existing,
      });
    }

    const apiKey = String(process.env.GEMINI_API_KEY || '').trim();
    const configuredModel = String(process.env.GEMINI_MODEL || 'gemini-flash-lite-latest').trim();
    if (!apiKey) {
      return res.status(503).json({
        status: 'error',
        message: 'AI translation is unavailable because GEMINI_API_KEY is not configured on the server.',
      });
    }

    const candidateModels = Array.from(
      new Set(
        [
          configuredModel,
          'gemini-flash-lite-latest',
          'gemini-flash-latest',
          'gemini-3.5-flash-lite',
        ].filter(Boolean)
      )
    );

    const systemPrompt = [
      'Translate the provided JSON fields (title, subtitle, summary, coverCaption, content) of a video game encyclopedia article into clear, neutral, natural encyclopedic Vietnamese.',
      'Strict rules:',
      '1. Keep official video game titles, studio names, and proper nouns accurate. You may keep the original English game title or add a natural Vietnamese subtitle.',
      '2. Preserve all Markdown headings (##, ###), lists, bold/italic markers, and inline image syntax ![caption](url). Translate only the caption text and NEVER alter URLs.',
      '3. Preserve [[Target]] and [[Target|Label]] wikilink targets: keep exact [[Target]] or use [[Target|Vietnamese label]] so internal links never break.',
      '4. Output ONLY a valid JSON object with exact keys title, subtitle, summary, coverCaption, content (all strings).',
    ].join('\n');

    const sourcePayload = {
      title: game.title || '',
      subtitle: game.subtitle || '',
      summary: game.summary || '',
      coverCaption: game.coverCaption || '',
      content: game.content || '',
    };

    const requestBody = JSON.stringify({
      systemInstruction: {
        parts: [{ text: systemPrompt }],
      },
      contents: [
        {
          role: 'user',
          parts: [{ text: JSON.stringify(sourcePayload) }],
        },
      ],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: 'application/json',
      },
    });

    let parsed;
    try {
      let response = null;
      for (const candidateModel of candidateModels) {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
          candidateModel
        )}:generateContent?key=${encodeURIComponent(apiKey)}`;
        response = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: requestBody,
          signal: AbortSignal.timeout(45000),
        });
        if (response.status !== 404) {
          break;
        }
        console.warn(`[GameVault Translate] Model ${candidateModel} returned 404, trying fallback`);
      }

      if (!response || !response.ok) {
        console.warn(`[GameVault Translate] Gemini HTTP ${response?.status || 'none'} for ${game.slug}`);
        return res.status(502).json({
          status: 'error',
          message: 'AI translation request failed. Please try again shortly.',
        });
      }

      const data = await response.json();
      const rawText = (data?.candidates?.[0]?.content?.parts || [])
        .map((part) => (typeof part?.text === 'string' ? part.text : ''))
        .join('')
        .trim();

      const cleaned = rawText
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();

      parsed = JSON.parse(cleaned);
      if (!parsed || typeof parsed.content !== 'string' || parsed.content.trim().length === 0) {
        console.warn(`[GameVault Translate] Invalid Gemini translation payload for ${game.slug}`);
        return res.status(502).json({
          status: 'error',
          message: 'AI translation request failed. Please try again shortly.',
        });
      }
    } catch (err) {
      console.warn(`[GameVault Translate] Request error for ${game.slug}:`, err?.message || err);
      return res.status(502).json({
        status: 'error',
        message: 'AI translation request failed. Please try again shortly.',
      });
    }

    const entry = {
      title: String(parsed.title || game.title).trim(),
      subtitle: String(parsed.subtitle ?? game.subtitle ?? '').trim(),
      summary: String(parsed.summary || game.summary).trim(),
      coverCaption: String(parsed.coverCaption ?? game.coverCaption ?? '').trim(),
      content: parsed.content.trim(),
      sourceVersion: game.version,
      translatedAt: new Date(),
    };

    await Game.updateOne({ _id: game._id }, { $set: { 'translations.vi': entry } });

    return res.status(200).json({
      lang: 'vi',
      cached: false,
      translation: entry,
    });
  } catch (error) {
    next(error);
  }
});

router.post(
  '/',
  requireAuth,
  requireVerified,
  [body('slug').optional().isString().trim(), ...ARTICLE_VALIDATORS],
  handleValidation,
  async (req, res, next) => {
    try {
      const genreExists = await Genre.exists({ _id: req.body.genre });
      if (!genreExists) {
        return res.status(400).json({ status: 'error', message: 'Genre does not exist' });
      }

      const slug = slugify(req.body.slug || req.body.title);
      if (!slug) {
        return res.status(400).json({ status: 'error', message: 'Valid title or slug is required' });
      }

      const slugTaken = await Game.exists({ slug });
      if (slugTaken) {
        return res.status(409).json({ status: 'error', message: 'Article slug already exists' });
      }

      const snapshot = buildSnapshotPayload(req.body);
      const links = extractWikiLinks(snapshot.content);

      const game = await Game.create({
        ...snapshot,
        slug,
        author: req.user._id,
        version: 1,
        archived: false,
        links,
      });

      const revision = await Revision.create({
        article: game._id,
        revisionNumber: 1,
        editor: req.user._id,
        ...snapshot,
        editSummary: 'Initial article creation',
        status: 'approved',
        reviewedBy: req.user._id,
      });

      game.currentRevision = revision._id;
      await game.save();

      const populated = await populateGame(game._id);
      res.status(201).json({ game: populated, revision });
    } catch (error) {
      next(error);
    }
  }
);

router.put(
  '/:slug',
  requireAuth,
  requireVerified,
  [
    body('baseVersion')
      .isInt({ min: 1 })
      .withMessage('Valid baseVersion is required')
      .toInt(),
    body('editSummary')
      .isString()
      .trim()
      .isLength({ min: 1, max: 200 })
      .withMessage('Edit summary is required and must be at most 200 characters'),
    ...ARTICLE_VALIDATORS,
  ],
  handleValidation,
  async (req, res, next) => {
    try {
      const game = await Game.findOne({ slug: req.params.slug });
      if (isHiddenFromUser(game, req.user)) {
        return res.status(404).json({ status: 'error', message: 'Article not found' });
      }

      const assignedTeam = game.editorialTeam
        ? await Team.findById(game.editorialTeam).lean()
        : null;

      if (game.editPolicy === 'admin_locked' && req.user.role !== 'admin') {
        return res.status(403).json({
          status: 'error',
          message: 'This article is locked and can only be edited by an administrator',
        });
      }

      if (game.editPolicy === 'team_only' && req.user.role !== 'admin') {
        if (!isTeamMember(assignedTeam, req.user._id.toString())) {
          return res.status(403).json({
            status: 'error',
            message: 'Only members of the assigned editorial team can edit this article',
          });
        }
      }

      if (req.body.baseVersion !== game.version) {
        const serverGame = await populateGame(game._id);
        return res.status(409).json({
          status: 'conflict',
          message: 'Edit conflict detected',
          serverVersion: game.version,
          serverGame,
        });
      }

      const genreExists = await Genre.exists({ _id: req.body.genre });
      if (!genreExists) {
        return res.status(400).json({ status: 'error', message: 'Genre does not exist' });
      }

      const snapshot = buildSnapshotPayload(req.body);
      const revisionNumber = await getNextRevisionNumber(game._id);

      if (req.user.role === 'admin') {
        const updatedGame = await Game.findOneAndUpdate(
          { _id: game._id, version: req.body.baseVersion },
          {
            $set: {
              ...snapshot,
              links: extractWikiLinks(snapshot.content),
            },
            $inc: { version: 1 },
          },
          { new: true }
        );

        if (!updatedGame) {
          const latestGame = await populateGame(game._id);
          return res.status(409).json({
            status: 'conflict',
            message: 'Edit conflict detected',
            serverVersion: latestGame.version,
            serverGame: latestGame,
          });
        }

        const revision = await Revision.create({
          article: game._id,
          revisionNumber,
          editor: req.user._id,
          ...snapshot,
          editSummary: req.body.editSummary,
          status: 'approved',
          reviewedBy: req.user._id,
        });

        updatedGame.currentRevision = revision._id;
        await updatedGame.save();

        const populated = await populateGame(updatedGame._id);
        return res.status(200).json({ applied: true, game: populated, revision });
      }

      if (assignedTeam) {
        const revision = await Revision.create({
          article: game._id,
          revisionNumber,
          editor: req.user._id,
          ...snapshot,
          editSummary: req.body.editSummary,
          status: 'pending_team',
        });

        const actorId = req.user._id.toString();
        const recipientIds = Array.from(
          new Set([
            assignedTeam.lead.toString(),
            ...(assignedTeam.members || []).map((member) => member.toString()),
          ])
        ).filter((id) => id !== actorId);

        if (recipientIds.length > 0) {
          await Notification.insertMany(
            recipientIds.map((recipient) => ({
              recipient,
              type: 'team_review_requested',
              articleSlug: game.slug,
              articleTitle: game.title,
              revisionNumber: revision.revisionNumber,
              message: `${req.user.username} submitted revision #${revision.revisionNumber} on ${game.title} for team peer review.`.slice(
                0,
                400
              ),
            }))
          );
        }

        return res.status(202).json({
          applied: false,
          message: 'Edit submitted for team peer review',
          revision,
        });
      }

      const revision = await Revision.create({
        article: game._id,
        revisionNumber,
        editor: req.user._id,
        ...snapshot,
        editSummary: req.body.editSummary,
        status: 'pending_admin',
      });

      res.status(202).json({
        applied: false,
        message: 'Edit submitted for admin verification',
        revision,
      });
    } catch (error) {
      next(error);
    }
  }
);

router.get('/:slug/revisions', optionalAuth, async (req, res, next) => {
  try {
    const game = await Game.findOne({ slug: req.params.slug }).select('_id archived').lean();
    if (isHiddenFromUser(game, req.user)) {
      return res.status(404).json({ status: 'error', message: 'Article not found' });
    }

    const revisions = await Revision.find({ article: game._id })
      .sort({ revisionNumber: -1, createdAt: -1 })
      .populate('editor', 'username role')
      .populate('teamReviewedBy', 'username')
      .populate('reviewedBy', 'username')
      .populate('genre', 'name slug');

    res.json(revisions);
  } catch (error) {
    next(error);
  }
});

router.post(
  '/:slug/revert/:revisionId',
  requireAuth,
  requireVerified,
  [param('revisionId').isMongoId().withMessage('Valid revision ID is required')],
  handleValidation,
  async (req, res, next) => {
    try {
      const game = await Game.findOne({ slug: req.params.slug });
      if (isHiddenFromUser(game, req.user)) {
        return res.status(404).json({ status: 'error', message: 'Article not found' });
      }

      const isAllowed =
        req.user.role === 'admin' || game.author.toString() === req.user._id.toString();
      if (!isAllowed) {
        return res.status(403).json({ status: 'error', message: 'Insufficient permissions' });
      }

      if (game.editPolicy === 'admin_locked' && req.user.role !== 'admin') {
        return res.status(403).json({
          status: 'error',
          message: 'This article is locked and can only be reverted by an administrator',
        });
      }

      if (game.editPolicy === 'team_only' && req.user.role !== 'admin') {
        const assignedTeam = game.editorialTeam
          ? await Team.findById(game.editorialTeam).lean()
          : null;
        if (!isTeamMember(assignedTeam, req.user._id.toString())) {
          return res.status(403).json({
            status: 'error',
            message: 'Only members of the assigned editorial team can revert this article',
          });
        }
      }

      const target = await Revision.findOne({
        _id: req.params.revisionId,
        article: game._id,
      });
      if (!target) {
        return res.status(404).json({ status: 'error', message: 'Revision not found' });
      }
      if (target.status !== 'approved') {
        return res.status(409).json({
          status: 'error',
          message: 'Only approved revisions can be reverted to',
        });
      }

      const snapshot = pickSnapshot(target);
      const genreExists = await Genre.exists({ _id: snapshot.genre });
      if (!genreExists) {
        return res.status(409).json({
          status: 'error',
          message: 'Referenced genre no longer exists',
        });
      }

      const revisionNumber = await getNextRevisionNumber(game._id);

      const revision = await Revision.create({
        article: game._id,
        revisionNumber,
        editor: req.user._id,
        ...snapshot,
        editSummary: `Reverted to revision #${target.revisionNumber}`,
        status: 'approved',
        reviewedBy: req.user._id,
      });

      const populated = await applySnapshotToGame(game, snapshot, revision._id);
      res.status(200).json({ game: populated, revision });
    } catch (error) {
      next(error);
    }
  }
);

router.patch(
  '/:slug/governance',
  requireAuth,
  requireRole('admin'),
  [
    body('editorialTeam')
      .optional({ nullable: true })
      .custom(
        (value) =>
          value === null || value === '' || mongoose.Types.ObjectId.isValid(String(value))
      )
      .withMessage('Valid editorial team ID or null is required'),
    body('editPolicy')
      .optional()
      .isIn(['open', 'team_only', 'admin_locked'])
      .withMessage('Edit policy must be open, team_only, or admin_locked'),
  ],
  handleValidation,
  async (req, res, next) => {
    try {
      const game = await Game.findOne({ slug: req.params.slug });
      if (!game) {
        return res.status(404).json({ status: 'error', message: 'Article not found' });
      }

      let nextEditorialTeam = game.editorialTeam;
      if (req.body.editorialTeam !== undefined) {
        if (req.body.editorialTeam === null || req.body.editorialTeam === '') {
          nextEditorialTeam = null;
        } else {
          const teamExists = await Team.exists({ _id: req.body.editorialTeam });
          if (!teamExists) {
            return res.status(400).json({
              status: 'error',
              message: 'Editorial team does not exist',
            });
          }
          nextEditorialTeam = req.body.editorialTeam;
        }
      }

      const nextEditPolicy =
        req.body.editPolicy !== undefined ? req.body.editPolicy : game.editPolicy;

      if (nextEditPolicy === 'team_only' && !nextEditorialTeam) {
        return res.status(400).json({
          status: 'error',
          message: 'Cannot set team_only edit policy without an assigned editorial team',
        });
      }

      game.editorialTeam = nextEditorialTeam;
      game.editPolicy = nextEditPolicy;
      await game.save();

      if (!nextEditorialTeam) {
        await Revision.updateMany(
          { article: game._id, status: 'pending_team' },
          { $set: { status: 'pending_admin' } }
        );
      }

      const populated = await populateGame(game._id);
      res.status(200).json({ status: 'ok', game: populated });
    } catch (error) {
      next(error);
    }
  }
);

router.delete('/:slug/permanent', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const game = await Game.findOne({ slug: req.params.slug });
    if (!game) {
      return res.status(404).json({ status: 'error', message: 'Article not found' });
    }

    if (!game.archived) {
      return res
        .status(409)
        .json({ status: 'error', message: 'Only archived articles can be permanently deleted' });
    }

    await Promise.all([
      Revision.deleteMany({ article: game._id }),
      Discussion.deleteMany({ article: game._id }),
      NewsItem.updateMany({ relatedGame: game._id }, { $set: { relatedGame: null } }),
      User.updateMany({ bookmarks: game._id }, { $pull: { bookmarks: game._id } }),
    ]);
    await Game.deleteOne({ _id: game._id });
    res.status(200).json({ status: 'ok', message: 'Article permanently deleted' });
  } catch (error) {
    next(error);
  }
});

router.delete('/:slug', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const game = await Game.findOne({ slug: req.params.slug });
    if (!game) {
      return res.status(404).json({ status: 'error', message: 'Article not found' });
    }

    game.archived = true;
    await game.save();
    const populated = await populateGame(game._id);
    res.status(200).json({ status: 'ok', message: 'Article archived', game: populated });
  } catch (error) {
    next(error);
  }
});

router.post('/:slug/restore', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const game = await Game.findOne({ slug: req.params.slug });
    if (!game) {
      return res.status(404).json({ status: 'error', message: 'Article not found' });
    }

    game.archived = false;
    await game.save();
    const populated = await populateGame(game._id);
    res.status(200).json({ status: 'ok', message: 'Article restored', game: populated });
  } catch (error) {
    next(error);
  }
});

export default router;
