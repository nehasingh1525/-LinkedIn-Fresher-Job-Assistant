import nodemailer from 'nodemailer';
import { getEnv } from '../config/env.js';

export function isEmailConfigured() {
  const env = getEnv();
  return Boolean(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS);
}

export async function sendEmail({ to, subject, text, html }) {
  const env = getEnv();
  if (!isEmailConfigured()) {
    return {
      sent: false,
      configured: false,
      reason: 'SMTP credentials (SMTP_HOST, SMTP_USER, SMTP_PASS) are not configured in server/.env.'
    };
  }

  const transporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    auth: {
      user: env.SMTP_USER,
      pass: env.SMTP_PASS
    }
  });

  const info = await transporter.sendMail({
    from: env.SMTP_FROM,
    to,
    subject,
    text,
    html
  });

  return { sent: true, configured: true, messageId: info.messageId };
}
