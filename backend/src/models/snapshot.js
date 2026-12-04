import mongoose from 'mongoose';

export function createSnapshotSchema() {
  return {
    title: {
      type: String,
      required: true,
      trim: true,
    },
    subtitle: {
      type: String,
      default: '',
      trim: true,
    },
    summary: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
    },
    content: {
      type: String,
      required: true,
    },
    coverImage: {
      type: String,
      default: '',
    },
    coverCaption: {
      type: String,
      default: '',
      trim: true,
      maxlength: 200,
    },
    developer: {
      type: String,
      required: true,
      trim: true,
    },
    publisher: {
      type: String,
      default: '',
      trim: true,
    },
    director: {
      type: String,
      default: '',
      trim: true,
    },
    composer: {
      type: String,
      default: '',
      trim: true,
    },
    engine: {
      type: String,
      default: '',
      trim: true,
    },
    modes: {
      type: String,
      default: '',
      trim: true,
    },
    releaseYear: {
      type: Number,
      required: true,
      min: 1950,
      max: 2100,
    },
    platforms: {
      type: [String],
      default: [],
    },
    genre: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Genre',
      required: true,
    },
    hasSpoilers: {
      type: Boolean,
      default: false,
    },
  };
}

export const SNAPSHOT_FIELDS = Object.keys(createSnapshotSchema());

export function pickSnapshot(source) {
  const snapshot = {};
  for (const field of SNAPSHOT_FIELDS) {
    if (source[field] !== undefined) {
      snapshot[field] = source[field];
    }
  }
  return snapshot;
}
