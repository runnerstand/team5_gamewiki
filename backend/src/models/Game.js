import mongoose from 'mongoose';
import { createSnapshotSchema } from './snapshot.js';

const translationEntrySchema = new mongoose.Schema(
  {
    title: {
      type: String,
      trim: true,
      default: '',
    },
    subtitle: {
      type: String,
      trim: true,
      default: '',
    },
    summary: {
      type: String,
      trim: true,
      default: '',
    },
    content: {
      type: String,
      default: '',
    },
    coverCaption: {
      type: String,
      trim: true,
      default: '',
    },
    sourceVersion: {
      type: Number,
      default: 0,
    },
    translatedAt: {
      type: Date,
      default: null,
    },
  },
  { _id: false }
);

const gameSchema = new mongoose.Schema(
  {
    ...createSnapshotSchema(),
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    rating: {
      type: Number,
      min: 0,
      max: 10,
      default: 0,
    },
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    currentRevision: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Revision',
      default: null,
    },
    version: {
      type: Number,
      default: 1,
    },
    archived: {
      type: Boolean,
      default: false,
    },
    links: {
      type: [String],
      default: [],
    },
    editorialTeam: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Team',
      default: null,
    },
    editPolicy: {
      type: String,
      enum: ['open', 'team_only', 'admin_locked'],
      default: 'open',
    },
    translations: {
      vi: {
        type: translationEntrySchema,
        default: null,
      },
    },
  },
  { timestamps: true }
);

export default mongoose.model('Game', gameSchema);
