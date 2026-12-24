import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, ShieldAlert } from 'lucide-react';
import { api, apiJson } from '../api/client.js';
import { LoadingSkeleton, PageHeader, StatCard, ToastStack } from '../components/UI.jsx';

export function AdminPage() {
  const [overview, setOverview] = useState(null);
  const [users, setUsers] = useState([]);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [ov, us, lg] = await Promise.all([
        api('/admin/overview'),
        api('/admin/users'),
        api('/admin/audit-logs')
      ]);
      setOverview(ov);
      setUsers(us.users || []);
      setLogs(lg.logs || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const toggleUserActive = async (u) => {
    try {
      await apiJson(`/admin/users/${u._id}`, 'PATCH', { isActive: !u.isActive });
      setNotice(`Updated status for ${u.email}.`);
      await load();
    } catch (err) {
      setError(err.message);
    }
  };

  const toggleSource = async (src) => {
    try {
      await apiJson(`/admin/sources/${src._id}`, 'PATCH', { isEnabled: !src.isEnabled });
      setNotice(`Updated source ${src.name}.`);
      await load();
    } catch (err) {
      setError(err.message);
    }
  };

  const syncSource = async (srcId) => {
    try {
      const res = await apiJson(`/admin/sources/${srcId}/sync`, 'POST', {});
      setNotice(`Synced ${res.ingested} new jobs.`);
      await load();
    } catch (err) {
      setError(err.message);
    }
  };

  if (loading) return <LoadingSkeleton rows={6} />;

  const stats = overview?.systemStats || {};

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="ADMINISTRATION & SYSTEM HEALTH"
        title="Admin Console"
        subtitle="Monitor platform health, AI provider usage, job sources, and account status. Private resumes and messages are never exposed."
      />

      <ToastStack error={error} notice={notice} onClearError={() => setError('')} onClearNotice={() => setNotice('')} />

      <section className="stat-grid">
        <StatCard label="Total Users" value={stats.totalUsers || 0} caption={`${stats.activeUsers || 0} active`} tone="blue" />
        <StatCard label="Total Jobs" value={stats.totalJobs || 0} caption="Stored across all sources" tone="purple" />
        <StatCard label="Applications" value={stats.totalApplications || 0} caption="Tracked pipelines" tone="green" />
        <StatCard label="Mock Interviews" value={stats.totalInterviews || 0} caption="Sessions created" tone="orange" />
        <StatCard label="DB / AI Health" value={overview?.apiHealth?.database || 'unknown'} caption={`Primary AI: ${overview?.apiHealth?.ai?.primaryProvider || 'none'}`} tone="purple" />
      </section>

      <div className="two-col-grid">
        <section className="panel">
          <h3>AI Usage & Cost Monitoring</h3>
          {(overview?.aiUsageByProvider || []).length === 0 ? (
            <p className="muted">No AI API calls recorded yet.</p>
          ) : (
            <table className="data-table">
              <thead><tr><th>Provider</th><th>Calls</th><th>Tokens</th><th>Est. USD</th><th>Errors</th></tr></thead>
              <tbody>
                {overview.aiUsageByProvider.map((p) => (
                  <tr key={p._id}><td>{p._id}</td><td>{p.calls}</td><td>{p.totalTokens}</td><td>${(p.totalCostUsd || 0).toFixed(4)}</td><td>{p.errors}</td></tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className="panel">
          <h3>Job Source Integrations</h3>
          <div className="recent-list">
            {(overview?.jobSources || []).map((s) => (
              <div key={s._id} className="notif-row">
                <div>
                  <strong>{s.name}</strong>
                  <p className="muted small-text">{s.providerType} · {s.lastSyncStatus} · {s.jobsIngestedCount} jobs</p>
                </div>
                <div className="btn-row">
                  <button type="button" className="button secondary" onClick={() => toggleSource(s)}>{s.isEnabled ? 'Disable' : 'Enable'}</button>
                  {s.providerType !== 'manual_linkedin' && (
                    <button type="button" className="button primary" disabled={!s.isEnabled} onClick={() => syncSource(s._id)}><RefreshCw size={13} /></button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      <div className="two-col-grid">
        <section className="panel">
          <h3>User Management (Privacy-Scoped)</h3>
          <table className="data-table">
            <thead><tr><th>Email</th><th>Role</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>
              {users.map((u) => (
                <tr key={u._id}>
                  <td>{u.email}</td>
                  <td>{u.role}</td>
                  <td>{u.isActive ? 'Active' : 'Suspended'}</td>
                  <td><button type="button" className="text-button" onClick={() => toggleUserActive(u)}>{u.isActive ? 'Suspend' : 'Activate'}</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="panel">
          <h3><ShieldAlert size={15} /> Recent Audit Logs</h3>
          <div className="recent-list">
            {logs.slice(0, 12).map((l) => (
              <div key={l._id} className="notif-row">
                <div>
                  <strong className="small-text">{l.action}</strong>
                  <p className="muted small-text">{l.actorRole} · {l.status} · {new Date(l.createdAt).toLocaleString()}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
