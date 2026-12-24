import React, { useCallback, useEffect, useState } from 'react';
import { Bell, CheckCheck, Clock } from 'lucide-react';
import { api, apiJson } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { EmptyState, LoadingSkeleton, PageHeader, ToastStack } from '../components/UI.jsx';

export function NotificationsPage() {
  const { setUnreadNotifications } = useAuth();
  const [data, setData] = useState({ notifications: [], unreadCount: 0, reminders: [], emailConfigured: false });
  const [reminderForm, setReminderForm] = useState({ title: '', dueAt: '', type: 'follow_up' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api('/notifications');
      setData(res);
      setUnreadNotifications(res.unreadCount || 0);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [setUnreadNotifications]);

  useEffect(() => { load(); }, [load]);

  const markRead = async (id) => {
    await apiJson(`/notifications/${id}/read`, 'PATCH', {});
    await load();
  };

  const markAllRead = async () => {
    await apiJson('/notifications/read-all', 'POST', {});
    setNotice('All notifications marked read.');
    await load();
  };

  const addReminder = async (e) => {
    e.preventDefault();
    try {
      await apiJson('/notifications/reminders', 'POST', reminderForm);
      setReminderForm({ title: '', dueAt: '', type: 'follow_up' });
      setNotice('Reminder scheduled.');
      await load();
    } catch (err) {
      setError(err.message);
    }
  };

  const completeReminder = async (id) => {
    await apiJson(`/notifications/reminders/${id}`, 'PATCH', { status: 'completed' });
    await load();
  };

  if (loading) return <LoadingSkeleton rows={5} />;

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="ALERTS & SCHEDULED REMINDERS"
        title="Notifications"
        subtitle={`In-app notifications active. Email delivery: ${data.emailConfigured ? 'SMTP configured' : 'Configure SMTP_* in server/.env to enable email alerts'}.`}
        actions={
          <button type="button" className="button secondary" onClick={markAllRead}><CheckCheck size={14} /> Mark all read</button>
        }
      />

      <ToastStack error={error} notice={notice} onClearError={() => setError('')} onClearNotice={() => setNotice('')} />

      <div className="two-col-grid">
        <section className="panel">
          <h3><Bell size={15} /> Notification Feed ({data.unreadCount} unread)</h3>
          {data.notifications.length === 0 ? (
            <EmptyState title="No notifications yet" detail="Application updates, resume checks, interviews, and reminders appear here." />
          ) : (
            <div className="recent-list">
              {data.notifications.map((n) => (
                <div key={n._id} className={`notif-row ${n.isRead ? 'read' : 'unread'}`}>
                  <div>
                    <strong>{n.title}</strong>
                    <p className="muted">{n.message}</p>
                    <small className="muted">{new Date(n.createdAt).toLocaleString()}</small>
                  </div>
                  {!n.isRead && (
                    <button type="button" className="text-button" onClick={() => markRead(n._id)}>Mark read</button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="panel">
          <h3><Clock size={15} /> Scheduled Reminders</h3>
          <form className="reminder-form" onSubmit={addReminder}>
            <input required placeholder="Reminder title (e.g. Follow up with HR)" value={reminderForm.title} onChange={(e) => setReminderForm({ ...reminderForm, title: e.target.value })} />
            <div className="form-grid">
              <input required type="datetime-local" value={reminderForm.dueAt} onChange={(e) => setReminderForm({ ...reminderForm, dueAt: e.target.value })} />
              <select value={reminderForm.type} onChange={(e) => setReminderForm({ ...reminderForm, type: e.target.value })}>
                <option value="follow_up">Follow-up</option>
                <option value="interview">Interview</option>
                <option value="learning">Learning</option>
                <option value="custom">Custom</option>
              </select>
            </div>
            <button type="submit" className="button primary">Schedule Reminder</button>
          </form>

          <div className="recent-list">
            {data.reminders.map((r) => (
              <div key={r._id} className="notif-row">
                <div>
                  <strong>{r.title}</strong>
                  <p className="muted">{new Date(r.dueAt).toLocaleString()} · {r.status}</p>
                </div>
                {r.status === 'pending' && (
                  <button type="button" className="text-button" onClick={() => completeReminder(r._id)}>Done</button>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
