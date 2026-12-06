import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema(
  {
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: [
        'revision_approved',
        'revision_rejected',
        'account_status',
        'team_review_requested',
        'team_forwarded',
        'team_membership',
      ],
      required: true,
    },
    articleSlug: {
      type: String,
      default: '',
    },
    articleTitle: {
      type: String,
      default: '',
    },
    revisionNumber: {
      type: Number,
      default: null,
    },
    message: {
      type: String,
      required: true,
      maxlength: 400,
    },
    read: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  { timestamps: true }
);

export default mongoose.model('Notification', notificationSchema);
