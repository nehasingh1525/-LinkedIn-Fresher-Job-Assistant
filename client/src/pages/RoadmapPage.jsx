import React, { useCallback, useEffect, useState } from 'react';
import { BookOpen, CheckSquare, Clock, Plus, Square } from 'lucide-react';
import { api, apiJson } from '../api/client.js';
import { EmptyState, LoadingSkeleton, PageHeader, ToastStack } from '../components/UI.jsx';

export function RoadmapPage() {
  const [data, setData] = useState({ roadmaps: [], milestones: [], progress: [] });
  const [jobs, setJobs] = useState([]);
  const [form, setForm] = useState({ targetJobId: '', targetRole: 'Full-Stack Software Engineer', dailyGoalMinutes: 60, totalWeeks: 4 });
  const [progressForm, setProgressForm] = useState({ roadmapId: '', skillName: '', hoursLogged: 1, notes: '' });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [rm, j] = await Promise.all([api('/roadmaps'), api('/jobs/discover?limit=30')]);
      setData(rm);
      setJobs(j.items || []);
      if (rm.roadmaps?.[0]?._id) {
        setProgressForm((p) => ({ ...p, roadmapId: p.roadmapId || rm.roadmaps[0]._id }));
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadAll(); }, [loadAll]);

  const generateRoadmap = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await apiJson('/roadmaps', 'POST', {
        ...form,
        targetJobId: form.targetJobId || null,
        dailyGoalMinutes: Number(form.dailyGoalMinutes),
        totalWeeks: Number(form.totalWeeks)
      });
      setNotice('Personalized learning roadmap created from your skill gaps.');
      await loadAll();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const toggleTask = async (milestoneId, taskId, currentDone) => {
    try {
      await apiJson(`/roadmaps/milestones/${milestoneId}/tasks/${taskId}`, 'PATCH', { completed: !currentDone });
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const logHours = async (e) => {
    e.preventDefault();
    if (!progressForm.roadmapId) return;
    setBusy(true);
    try {
      await apiJson(`/roadmaps/${progressForm.roadmapId}/progress`, 'POST', {
        skillName: progressForm.skillName,
        hoursLogged: Number(progressForm.hoursLogged),
        notes: progressForm.notes
      });
      setNotice('Learning progress logged.');
      setProgressForm((p) => ({ ...p, skillName: '', notes: '' }));
      await loadAll();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <LoadingSkeleton rows={6} />;

  const activeRoadmap = data.roadmaps[0];
  const activeMilestones = activeRoadmap
    ? data.milestones.filter((m) => m.roadmapId === activeRoadmap._id)
    : [];

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="SKILL GAP & CAREER DEVELOPMENT"
        title="Career Learning Roadmap"
        subtitle="Compare your skills against target roles, follow weekly milestones with curated docs, and track study hours."
      />

      <ToastStack error={error} notice={notice} onClearError={() => setError('')} onClearNotice={() => setNotice('')} />

      <div className="two-col-grid">
        <form className="panel" onSubmit={generateRoadmap}>
          <h3>Generate Personalized Roadmap</h3>
          <div className="form-grid">
            <label>Target Job (optional)
              <select value={form.targetJobId} onChange={(e) => {
                const j = jobs.find((item) => item._id === e.target.value);
                setForm({ ...form, targetJobId: e.target.value, targetRole: j?.title || form.targetRole });
              }}>
                <option value="">Role-based roadmap</option>
                {jobs.map((j) => <option key={j._id} value={j._id}>{j.title} — {j.company}</option>)}
              </select>
            </label>
            <label>Target Role<input required value={form.targetRole} onChange={(e) => setForm({ ...form, targetRole: e.target.value })} /></label>
            <label>Daily Goal (minutes)<input type="number" min={15} max={480} value={form.dailyGoalMinutes} onChange={(e) => setForm({ ...form, dailyGoalMinutes: e.target.value })} /></label>
            <label>Duration (weeks)<input type="number" min={1} max={16} value={form.totalWeeks} onChange={(e) => setForm({ ...form, totalWeeks: e.target.value })} /></label>
          </div>
          <button type="submit" className="button primary" disabled={busy}><Plus size={14} /> Build Roadmap</button>
        </form>

        <form className="panel" onSubmit={logHours}>
          <h3><Clock size={15} /> Log Study Hours & Progress</h3>
          <div className="form-grid">
            <label>Skill Studied<input required value={progressForm.skillName} onChange={(e) => setProgressForm({ ...progressForm, skillName: e.target.value })} placeholder="e.g. React, SQL, DSA" /></label>
            <label>Hours Logged<input type="number" step="0.5" min="0.5" max="24" required value={progressForm.hoursLogged} onChange={(e) => setProgressForm({ ...progressForm, hoursLogged: e.target.value })} /></label>
            <label className="span-two">Notes / Topics Covered<input value={progressForm.notes} onChange={(e) => setProgressForm({ ...progressForm, notes: e.target.value })} placeholder="What did you build or practice?" /></label>
          </div>
          <button type="submit" className="button secondary" disabled={busy || !activeRoadmap}>Log Progress</button>
        </form>
      </div>

      {!activeRoadmap ? (
        <div className="panel">
          <EmptyState title="No learning roadmap yet" detail="Generate a roadmap above based on your target role or saved job." />
        </div>
      ) : (
        <div className="page-stack">
          <section className="panel">
            <div className="panel-heading">
              <div>
                <h3>{activeRoadmap.title}</h3>
                <p className="muted">Daily target: {activeRoadmap.dailyGoalMinutes} min · Missing skills: {activeRoadmap.missingSkills?.join(', ') || 'None'}</p>
              </div>
              <div className="match-number">{activeRoadmap.completionPercentage || 0}<small>%</small></div>
            </div>
            <div className="bar-track"><div className="bar-fill" style={{ width: `${activeRoadmap.completionPercentage || 0}%` }} /></div>
          </section>

          <div className="cards-list">
            {activeMilestones.map((m) => (
              <article key={m._id} className="panel milestone-card">
                <div className="panel-heading">
                  <div>
                    <span className="chip accent">Week {m.weekNumber} · {m.skillName} · {m.priority}</span>
                    <h3>{m.title}</h3>
                  </div>
                  <span className="chip">{m.completed ? 'Completed' : 'In Progress'}</span>
                </div>

                <div className="task-list">
                  {(m.dailyTasks || []).map((t) => (
                    <button key={t._id} type="button" className={`task-row ${t.completed ? 'done' : ''}`} onClick={() => toggleTask(m._id, t._id, t.completed)}>
                      {t.completed ? <CheckSquare size={16} color="#38a169" /> : <Square size={16} />}
                      <span>{t.title}</span>
                      <small className="muted">{t.estimatedMinutes}m</small>
                    </button>
                  ))}
                </div>

                <div className="milestone-meta">
                  <div><strong>Project Recommendation:</strong> {m.projectRecommendation}</div>
                  <div><strong>Revision Plan:</strong> {m.revisionPlan}</div>
                  {m.resources?.length > 0 && (
                    <div>
                      <strong><BookOpen size={13} /> Verified Documentation:</strong>{' '}
                      {m.resources.map((r, i) => (
                        <React.Fragment key={r.url}>
                          {i > 0 && ' · '}
                          <a href={r.url} target="_blank" rel="noreferrer">{r.title} ↗</a>
                        </React.Fragment>
                      ))}
                    </div>
                  )}
                </div>
              </article>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
