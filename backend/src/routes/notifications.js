import express from 'express';
import { param } from 'express-validator';
import Notification from '../models/Notification.js';
import { requireAuth } from '../middleware/auth.js';
import { handleValidation } from '../middleware/validate.js';

const router = express.Router();

router.get('/', requireAuth, async (req, res, next) => {
  try {
    const [notifications, unreadCount] = await Promise.all([
      Notification.find({ recipient: req.user._id }).sort({ createdAt: -1 }).limit(30),
      Notification.countDocuments({ recipient: req.user._id, read: false }),
    ]);

    res.json({ notifications, unreadCount });
  } catch (error) {
    next(error);
  }
});

router.post('/read-all', requireAuth, async (req, res, next) => {
  try {
    await Notification.updateMany(
      { recipient: req.user._id, read: false },
      { $set: { read: true } }
    );

    res.json({ status: 'ok', unreadCount: 0 });
  } catch (error) {
    next(error);
  }
});

router.post(
  '/:id/read',
  requireAuth,
  [param('id').isMongoId().withMessage('Valid notification ID is required')],
  handleValidation,
  async (req, res, next) => {
    try {
      const notification = await Notification.findOneAndUpdate(
        { _id: req.params.id, recipient: req.user._id },
        { $set: { read: true } },
        { new: true }
      );

      if (!notification) {
        return res.status(404).json({ status: 'error', message: 'Notification not found' });
      }

      const unreadCount = await Notification.countDocuments({
        recipient: req.user._id,
        read: false,
      });

      res.json({ notification, unreadCount });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
