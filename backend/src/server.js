import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { connectDB, getDbState } from './config/db.js';
import './models/User.js';
import './models/Genre.js';
import './models/Game.js';

const app = express();

app.use(cors());
app.use(express.json());

app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'gamevault-api',
    dbState: getDbState(),
  });
});

app.use((req, res) => {
  res.status(404).json({
    status: 'error',
    message: 'Route not found',
  });
});

app.use((err, req, res, next) => {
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
