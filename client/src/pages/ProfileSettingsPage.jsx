import React, { useEffect, useState } from 'react';
import { Shield, Sliders, Trash2 } from 'lucide-react';
import { api, apiJson } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { LoadingSkeleton, PageHeader, ToastStack } from '../components/UI.jsx';

export function ProfileSettingsPage() {
  const { user, refreshMe } = useAuth();
  const [profile, setProfile] = useState(null);
  const [weights, setWeights] = useState(user?.matchingWeights || {});
  const [prefs, setPrefs] = useState(user?.notificationPreferences || {});
  const [sessions, setSessions] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    Promise.all([api('/profile'), api('/auth/sessions')])
      .then(([p, s]) => {
        setProfile(p.profile);
        setSessions(s.sessions || []);
      })
      .catch((e) => setError(e.message));
  }, []);

  const saveProfile = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await apiJson('/profile', 'PUT', profile);
      setProfile(res.profile);
      await refreshMe();
      setNotice('Candidate profile saved.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const saveWeights = async () => {
    setBusy(true);
    try {
      const res = await apiJson('/auth/matching-weights', 'PUT', Object.fromEntries(
        Object.entries(weights).map(([k, v]) => [k, Number(v) || 0])
      ));
      setWeights(res.matchingWeights);
      await refreshMe();
      setNotice('Matching weights saved.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const savePrefs = async () => {
    setBusy(true);
    try {
      const res = await apiJson('/auth/notification-preferences', 'PUT', prefs);
      setPrefs(res.notificationPreferences);
      setNotice('Notification preferences saved.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const revokeSession = async (tokenId) => {
    await api(`/auth/sessions/${tokenId}`, { method: 'DELETE' });
    setSessions((prev) => prev.filter((s) => s.tokenId !== tokenId));
    setNotice('Session revoked.');
  };

  const requestVerify = async () => {
    const res = await apiJson('/auth/request-verification', 'POST', {});
    setNotice(res.devVerificationToken ? `${res.message} Dev token: ${res.devVerificationToken}` : res.message);
  };

  if (!profile) return <LoadingSkeleton rows={6} />;

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="CANDIDATE PROFILE, WEIGHTS & SECURITY"
        title="Profile & Settings"
        subtitle="Configure candidate type, factual skills & projects, matching weights, notification channels, and active sessions."
      />

      <ToastStack error={error} notice={notice} onClearError={() => setError('')} onClearNotice={() => setNotice('')} />

      <form className="panel" onSubmit={saveProfile}>
        <h3>Candidate Profile</h3>
        <div className="form-grid">
          <label>Candidate Type
            <select value={profile.candidateType || 'fresher'} onChange={(e) => setProfile({ ...profile, candidateType: e.target.value })}>
              <option value="fresher">Fresher</option>
              <option value="student">Student</option>
              <option value="graduate">Recent Graduate</option>
              <option value="experienced">Experienced</option>
            </select>
          </label>
          <label>Years of Experience<input type="number" min={0} max={50} step="0.5" value={profile.yearsOfExperience ?? 0} onChange={(e) => setProfile({ ...profile, yearsOfExperience: Number(e.target.value) })} /></label>
          <label>Full Name<input required value={profile.fullName || ''} onChange={(e) => setProfile({ ...profile, fullName: e.target.value })} /></label>
          <label>Email<input required type="email" value={profile.email || ''} onChange={(e) => setProfile({ ...profile, email: e.target.value })} /></label>
          <label>Phone<input value={profile.phone || ''} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} /></label>
          <label>College / University<input value={profile.college || ''} onChange={(e) => setProfile({ ...profile, college: e.target.value })} /></label>
          <label>Degree<input value={profile.degree || ''} onChange={(e) => setProfile({ ...profile, degree: e.target.value })} placeholder="e.g. B.Tech" /></label>
          <label>Branch / Major<input value={profile.branch || ''} onChange={(e) => setProfile({ ...profile, branch: e.target.value })} placeholder="e.g. Computer Science" /></label>
          <label>Graduation Year<input value={profile.graduationYear || ''} onChange={(e) => setProfile({ ...profile, graduationYear: e.target.value })} placeholder="e.g. 2026" /></label>
          <label>CGPA / Percentage<input value={profile.score || ''} onChange={(e) => setProfile({ ...profile, score: e.target.value })} /></label>
          <label>Preferred Roles<input value={profile.preferredRoles || ''} onChange={(e) => setProfile({ ...profile, preferredRoles: e.target.value })} placeholder="Software Engineer, Frontend Developer" /></label>
          <label>Preferred Locations<input value={profile.preferredLocations || ''} onChange={(e) => setProfile({ ...profile, preferredLocations: e.target.value })} placeholder="Bengaluru, Remote" /></label>
          <label>Expected Salary<input value={profile.expectedSalary || ''} onChange={(e) => setProfile({ ...profile, expectedSalary: e.target.value })} placeholder="e.g. 6 LPA" /></label>
          <label>GitHub / Portfolio URL<input value={profile.githubUrl || ''} onChange={(e) => setProfile({ ...profile, githubUrl: e.target.value })} /></label>
          <label className="span-two">Technical Skills (comma-separated)<textarea rows={2} value={profile.technicalSkills || ''} onChange={(e) => setProfile({ ...profile, technicalSkills: e.target.value })} /></label>
          <label className="span-two">Programming Languages (comma-separated)<textarea rows={2} value={profile.programmingLanguages || ''} onChange={(e) => setProfile({ ...profile, programmingLanguages: e.target.value })} /></label>
          <label className="span-two">Projects (only verified work you built)<textarea rows={3} value={profile.projects || ''} onChange={(e) => setProfile({ ...profile, projects: e.target.value })} /></label>
        </div>
        <button type="submit" className="button primary" disabled={busy}>Save Candidate Profile</button>
      </form>

      <div className="two-col-grid">
        <section className="panel">
          <h3><Sliders size={15} /> Configurable Matching Weights</h3>
          <p className="muted">Weights are automatically normalized across available job & profile parameters.</p>
          <div className="form-grid">
            {Object.entries({
              technicalSkills: 'Technical Skills',
              education: 'Education',
              experience: 'Experience',
              projects: 'Projects',
              jobRoleRelevance: 'Role Relevance',
              location: 'Location',
              graduationYear: 'Graduation Year',
              resumeRelevance: 'Resume Relevance'
            }).map(([key, label]) => (
              <label key={key}>
                {label} (%)
                <input type="number" min={0} max={100} value={weights[key] ?? 0} onChange={(e) => setWeights({ ...weights, [key]: Number(e.target.value) })} />
              </label>
            ))}
          </div>
          <button type="button" className="button secondary" disabled={busy} onClick={saveWeights}>Save Matching Weights</button>
        </section>

        <section className="panel">
          <h3><Shield size={15} /> Account Security & Notifications</h3>
          <div className="setting-row">
            <span>Email verification status</span>
            <strong>{user?.emailVerified ? 'Verified' : <button type="button" className="text-button" onClick={requestVerify}>Verify Email</button>}</strong>
          </div>
          <div className="filter-toggles vertical">
            <label className="check-inline"><input type="checkbox" checked={Boolean(prefs.inApp)} onChange={(e) => setPrefs({ ...prefs, inApp: e.target.checked })} /> In-app notifications</label>
            <label className="check-inline"><input type="checkbox" checked={Boolean(prefs.email)} onChange={(e) => setPrefs({ ...prefs, email: e.target.checked })} /> Email notifications (requires SMTP)</label>
            <label className="check-inline"><input type="checkbox" checked={Boolean(prefs.interviews)} onChange={(e) => setPrefs({ ...prefs, interviews: e.target.checked })} /> Upcoming interview reminders</label>
            <label className="check-inline"><input type="checkbox" checked={Boolean(prefs.followUps)} onChange={(e) => setPrefs({ ...prefs, followUps: e.target.checked })} /> Application follow-up reminders</label>
          </div>
          <button type="button" className="button secondary" disabled={busy} onClick={savePrefs}>Save Notification Preferences</button>

          <h4 style={{ marginTop: 18 }}>Active Sessions ({sessions.length})</h4>
          <div className="recent-list">
            {sessions.map((s) => (
              <div key={s.tokenId} className="notif-row">
                <div>
                  <strong className="small-text">{s.current ? 'Current session' : 'Browser session'}</strong>
                  <p className="muted small-text">{s.ip} · {new Date(s.createdAt).toLocaleDateString()}</p>
                </div>
                <button type="button" className="icon-btn" title="Revoke session" onClick={() => revokeSession(s.tokenId)}><Trash2 size={14} /></button>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
