import mongoose from 'mongoose';
import { createSnapshotSchema } from './snapshot.js';

export { SNAPSHOT_FIELDS, pickSnapshot } from './snapshot.js';

const revisionSchema = new mongoose.Schema(
  {
    article: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Game',
      required: true,
    },
    revisionNumber: {
      type: Number,
      required: true,
    },
    editor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    ...createSnapshotSchema(),
    editSummary: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    status: {
      type: String,
      enum: ['pending_team', 'pending_admin', 'pending', 'approved', 'rejected'],
      default: 'pending_admin',
      index: true,
    },
    teamReviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    teamReviewedAt: {
      type: Date,
      default: null,
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    rejectReason: {
      type: String,
      default: '',
      trim: true,
      maxlength: 300,
    },
  },
  { timestamps: true }
);

revisionSchema.index({ article: 1, revisionNumber: -1 });

export default mongoose.model('Revision', revisionSchema);
