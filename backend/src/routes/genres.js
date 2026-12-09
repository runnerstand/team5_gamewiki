import express from 'express';
import { body, param } from 'express-validator';
import Game from '../models/Game.js';
import Genre from '../models/Genre.js';
import Revision from '../models/Revision.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { handleValidation } from '../middleware/validate.js';
import { slugify } from '../utils/wikilinks.js';

const router = express.Router();

const GENRE_VALIDATORS = [
  body('name').isString().trim().notEmpty().withMessage('Genre name is required'),
  body('slug').optional().isString().trim(),
  body('description').optional().isString().trim(),
];

router.get('/', async (req, res, next) => {
  try {
    const genres = await Genre.find().sort({ name: 1 });
    res.json(genres);
  } catch (error) {
    next(error);
  }
});

router.post(
  '/',
  requireAuth,
  requireRole('admin'),
  GENRE_VALIDATORS,
  handleValidation,
  async (req, res, next) => {
    try {
      const { name } = req.body;
      const slug = slugify(req.body.slug || name);
      if (!slug) {
        return res.status(400).json({ status: 'error', message: 'Valid genre name is required' });
      }

      const existing = await Genre.findOne({ $or: [{ slug }, { name }] });
      if (existing) {
        return res.status(409).json({ status: 'error', message: 'Genre already exists' });
      }

      const genre = await Genre.create({
        name,
        slug,
        description: req.body.description || '',
      });
      res.status(201).json(genre);
    } catch (error) {
      next(error);
    }
  }
);

router.put(
  '/:id',
  requireAuth,
  requireRole('admin'),
  [param('id').isMongoId().withMessage('Valid genre ID is required'), ...GENRE_VALIDATORS],
  handleValidation,
  async (req, res, next) => {
    try {
      const genre = await Genre.findById(req.params.id);
      if (!genre) {
        return res.status(404).json({ status: 'error', message: 'Genre not found' });
      }

      const { name } = req.body;
      const slug = slugify(req.body.slug || name);
      if (!slug) {
        return res.status(400).json({ status: 'error', message: 'Valid genre name is required' });
      }

      const conflict = await Genre.findOne({
        _id: { $ne: genre._id },
        $or: [{ slug }, { name }],
      });
      if (conflict) {
        return res.status(409).json({ status: 'error', message: 'Genre name or slug already exists' });
      }

      genre.name = name;
      genre.slug = slug;
      if (req.body.description !== undefined) {
        genre.description = req.body.description;
      }
      await genre.save();

      res.status(200).json(genre);
    } catch (error) {
      next(error);
    }
  }
);

router.delete(
  '/:id',
  requireAuth,
  requireRole('admin'),
  [param('id').isMongoId().withMessage('Valid genre ID is required')],
  handleValidation,
  async (req, res, next) => {
    try {
      const genre = await Genre.findById(req.params.id);
      if (!genre) {
        return res.status(404).json({ status: 'error', message: 'Genre not found' });
      }

      const [inUseByGame, inUseByRevision] = await Promise.all([
        Game.exists({ genre: genre._id }),
        Revision.exists({ genre: genre._id }),
      ]);
      if (inUseByGame || inUseByRevision) {
        return res.status(409).json({
          status: 'error',
          message: 'Cannot delete a genre still referenced by articles or revision history',
        });
      }

      await genre.deleteOne();
      res.status(200).json({ status: 'ok', message: 'Genre deleted' });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
