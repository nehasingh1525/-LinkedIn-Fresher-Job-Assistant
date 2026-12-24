import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { Notification, Reminder } from '../models/index.js';
import { isEmailConfigured } from '../services/emailService.js';
import { createNotification } from '../services/notificationService.js';

const reminderSchema = z.object({
  title: z.string().min(2).max(200),
  dueAt: z.string().min(4),
  type: z.enum(['follow_up', 'interview', 'learning', 'custom']).default('custom'),
  applicationId: z.string().nullable().optional(),
  emailNotify: z.boolean().optional().default(false)
});

export function createNotificationRouter() {
  const router = Router();

  router.get('/', requireAuth, async (req, res, next) => {
    try {
      // Trigger any due pending reminders into notifications automatically
      const dueReminders = await Reminder.find({
        userId: req.user._id,
        status: 'pending',
        dueAt: { $lte: new Date() }
      });

      for (const rem of dueReminders) {
        await createNotification({
          userId: req.user._id,
          type: rem.type === 'interview' ? 'upcoming_interview' : rem.type === 'learning' ? 'learning_milestone' : 'follow_up',
          title: `Reminder: ${rem.title}`,
          message: `Scheduled reminder for ${new Date(rem.dueAt).toLocaleString()} is due.`,
          link: rem.applicationId ? '/applications' : '/notifications'
        });
        rem.status = 'triggered';
        await rem.save();
      }

      const [notifications, unreadCount, reminders] = await Promise.all([
        Notification.find({ userId: req.user._id }).sort({ createdAt: -1 }).limit(60).lean(),
        Notification.countDocuments({ userId: req.user._id, isRead: false }),
        Reminder.find({ userId: req.user._id }).sort({ dueAt: 1 }).limit(40).lean()
      ]);

      return res.json({
        notifications,
        unreadCount,
        reminders,
        emailConfigured: isEmailConfigured(),
        preferences: req.user.notificationPreferences
      });
    } catch (error) {
      return next(error);
    }
  });

  router.patch('/:id/read', requireAuth, async (req, res, next) => {
    try {
      const notif = await Notification.findOneAndUpdate(
        { _id: req.params.id, userId: req.user._id },
        { $set: { isRead: true, readAt: new Date() } },
        { returnDocument: 'after' }
      );
      if (!notif) return res.status(404).json({ error: 'Notification not found.' });
      return res.json({ notification: notif });
    } catch (error) {
      return next(error);
    }
  });

  router.post('/read-all', requireAuth, async (req, res, next) => {
    try {
      await Notification.updateMany(
        { userId: req.user._id, isRead: false },
        { $set: { isRead: true, readAt: new Date() } }
      );
      return res.json({ ok: true });
    } catch (error) {
      return next(error);
    }
  });

  router.post('/reminders', requireAuth, validateBody(reminderSchema), async (req, res, next) => {
    try {
      const reminder = await Reminder.create({
        userId: req.user._id,
        ...req.validatedBody,
        dueAt: new Date(req.validatedBody.dueAt)
      });
      return res.status(201).json({ reminder });
    } catch (error) {
      return next(error);
    }
  });

  router.patch('/reminders/:id', requireAuth, async (req, res, next) => {
    try {
      const status = ['pending', 'dismissed', 'completed'].includes(req.body.status) ? req.body.status : 'completed';
      const reminder = await Reminder.findOneAndUpdate(
        { _id: req.params.id, userId: req.user._id },
        { $set: { status } },
        { returnDocument: 'after' }
      );
      if (!reminder) return res.status(404).json({ error: 'Reminder not found.' });
      return res.json({ reminder });
    } catch (error) {
      return next(error);
    }
  });

  return router;
}
