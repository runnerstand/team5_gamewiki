import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { connectDB, getDbState } from './config/db.js';
import authRoutes from './routes/auth.js';
import gameRoutes from './routes/games.js';
import revisionRoutes from './routes/revisions.js';
import genreRoutes from './routes/genres.js';
import notificationRoutes from './routes/notifications.js';
import userRoutes from './routes/users.js';
import aiRoutes from './routes/ai.js';
import newsRoutes from './routes/news.js';
import discussionRoutes from './routes/discussions.js';
import teamRoutes from './routes/teams.js';
import uploadRoutes, { uploadsDir } from './routes/uploads.js';

const app = express();

const allowedOrigins = String(process.env.CORS_ORIGIN || '')
  .split(',')
  .map((item) => item.trim().replace(/\/+$/, ''))
  .filter(Boolean);

app.use(
  allowedOrigins.length > 0
    ? cors({
        origin(origin, callback) {
          if (!origin) {
            return callback(null, true);
          }
          const normalized = origin.trim().replace(/\/+$/, '');
          if (allowedOrigins.includes(normalized)) {
            return callback(null, true);
          }
          const err = new Error('Not allowed by CORS');
          err.statusCode = 403;
          return callback(err);
        },
      })
    : cors()
);
app.use(express.json());
app.use('/uploads', express.static(uploadsDir));

app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'gamevault-api',
    dbState: getDbState(),
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/games', gameRoutes);
app.use('/api/revisions', revisionRoutes);
app.use('/api/genres', genreRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/users', userRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/news', newsRoutes);
app.use('/api/discussions', discussionRoutes);
app.use('/api/teams', teamRoutes);
app.use('/api/uploads', uploadRoutes);

app.use((req, res) => {
  res.status(404).json({
    status: 'error',
    message: 'Route not found',
  });
});

app.use((err, req, res, next) => {
  if (err.name === 'CastError') {
    return res.status(400).json({ status: 'error', message: 'Invalid resource identifier' });
  }
  if (err.name === 'ValidationError') {
    return res.status(400).json({ status: 'error', message: err.message });
  }
  if (err.code === 11000) {
    return res.status(409).json({ status: 'error', message: 'Duplicate resource conflict' });
  }

  const statusCode = err.statusCode || err.status || 500;
  res.status(statusCode).json({
    status: 'error',
    message: err.message || 'Internal server error',
  });
});

const PORT = process.env.PORT || 5000;

connectDB();

app.listen(PORT, () => {
  console.log(`GameVault API listening on port ${PORT}`);
});
