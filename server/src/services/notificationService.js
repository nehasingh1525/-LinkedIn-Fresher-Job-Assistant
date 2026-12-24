import { Notification, User } from '../models/index.js';
import { sendEmail, isEmailConfigured } from './emailService.js';

export async function createNotification({ userId, type = 'system', title, message, link = '', metadata = {} }) {
  const user = await User.findById(userId).select('email notificationPreferences');
  if (!user) return null;

  const prefs = user.notificationPreferences || { inApp: true, email: false };
  const notif = await Notification.create({
    userId,
    type,
    title,
    message,
    link,
    metadata,
    isRead: false
  });

  if (prefs.email && isEmailConfigured() && user.email) {
    const emailRes = await sendEmail({
      to: user.email,
      subject: `[NextStep] ${title}`,
      text: `${title}\n\n${message}${link ? `\n\nOpen in NextStep: ${link}` : ''}`
    }).catch(() => ({ sent: false }));

    if (emailRes?.sent) {
      notif.emailSent = true;
      await notif.save();
    }
  }

  return notif;
}
