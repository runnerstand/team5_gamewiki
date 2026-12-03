import mongoose from 'mongoose';

const DB_STATES = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

export function getDbState() {
  return DB_STATES[mongoose.connection.readyState] || 'disconnected';
}

export async function connectDB() {
  const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/gamevault';
  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000, family: 4 });
    console.log('MongoDB connected');
  } catch (error) {
    console.warn(`MongoDB unavailable: ${error.message}`);
  }
}
