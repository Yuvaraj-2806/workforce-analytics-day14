import express from 'express';
import { Notification, isValidObjectId } from '../db.js';
import { authMiddleware } from '../auth.js';

const router = express.Router();

// GET /api/v1/notifications
router.get('/', authMiddleware, async (req, res) => {
  try {
    const { companyId, userId } = req.authScope;

    const notifications = await Notification.find({ companyId, userId })
      .sort({ createdAt: -1 })
      .limit(50);

    const unreadCount = await Notification.countDocuments({ companyId, userId, isRead: false });

    return res.json({
      success: true,
      data: notifications,
      unreadCount,
    });
  } catch (err) {
    return res.status(500).json({ error: 'server_error', message: err.message });
  }
});

// PATCH /api/v1/notifications/:id/read
router.patch('/:id/read', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ error: 'invalid_id', message: 'Invalid notification ID' });
    }

    const { companyId, userId } = req.authScope;
    const notification = await Notification.findOneAndUpdate(
      { _id: id, companyId, userId },
      { isRead: true },
      { new: true }
    );

    if (!notification) {
      return res.status(404).json({ error: 'not_found', message: 'Notification not found' });
    }

    return res.json({ success: true, data: notification });
  } catch (err) {
    return res.status(500).json({ error: 'server_error', message: err.message });
  }
});

// PATCH /api/v1/notifications/mark-all-read
router.patch('/mark-all-read', authMiddleware, async (req, res) => {
  try {
    const { companyId, userId } = req.authScope;
    await Notification.updateMany({ companyId, userId, isRead: false }, { isRead: true });
    return res.json({ success: true, message: 'All notifications marked as read' });
  } catch (err) {
    return res.status(500).json({ error: 'server_error', message: err.message });
  }
});

export default router;
