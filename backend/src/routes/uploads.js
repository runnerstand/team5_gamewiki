import express from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import multer from 'multer';
import { requireAuth, requireVerified } from '../middleware/auth.js';

const router = express.Router();

export const uploadsDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../uploads'
);
fs.mkdirSync(uploadsDir, { recursive: true });

const MIME_TO_EXT = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
};

const storage = multer.diskStorage({
  destination(req, file, cb) {
    cb(null, uploadsDir);
  },
  filename(req, file, cb) {
    const ext = MIME_TO_EXT[file.mimetype] || '.jpg';
    cb(null, `cover-${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`);
  },
});

function fileFilter(req, file, cb) {
  if (!MIME_TO_EXT[file.mimetype]) {
    const err = new Error('Only JPEG (.jpg) and PNG (.png) images are allowed');
    err.statusCode = 400;
    return cb(err);
  }
  cb(null, true);
}

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 2 * 1024 * 1024 },
});

async function hasValidImageMagicBytes(filePath, mimetype) {
  const handle = await fs.promises.open(filePath, 'r');
  try {
    const buffer = Buffer.alloc(8);
    const { bytesRead } = await handle.read(buffer, 0, 8, 0);
    if (mimetype === 'image/jpeg') {
      return bytesRead >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    }
    if (mimetype === 'image/png') {
      return (
        bytesRead >= 8 &&
        buffer[0] === 0x89 &&
        buffer[1] === 0x50 &&
        buffer[2] === 0x4e &&
        buffer[3] === 0x47 &&
        buffer[4] === 0x0d &&
        buffer[5] === 0x0a &&
        buffer[6] === 0x1a &&
        buffer[7] === 0x0a
      );
    }
    return false;
  } finally {
    await handle.close();
  }
}

router.post('/cover', requireAuth, requireVerified, (req, res, next) => {
  upload.single('cover')(req, res, async (err) => {
    if (err) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({
          status: 'error',
          message: 'Cover image must be 2 MB or smaller',
        });
      }
      if (err.statusCode === 400 || err instanceof multer.MulterError) {
        return res.status(400).json({
          status: 'error',
          message: err.message || 'Invalid cover image upload',
        });
      }
      return next(err);
    }

    if (!req.file) {
      return res.status(400).json({
        status: 'error',
        message: 'Cover image file is required',
      });
    }

    try {
      const valid = await hasValidImageMagicBytes(req.file.path, req.file.mimetype);
      if (!valid) {
        await fs.promises.unlink(req.file.path).catch(() => {});
        return res.status(400).json({
          status: 'error',
          message: 'Uploaded file is not a valid JPEG or PNG image',
        });
      }

      return res.status(201).json({ url: `/uploads/${req.file.filename}` });
    } catch (verifyError) {
      await fs.promises.unlink(req.file.path).catch(() => {});
      return next(verifyError);
    }
  });
});

export default router;
