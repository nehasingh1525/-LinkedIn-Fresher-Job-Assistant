import React, { useCallback, useEffect, useState } from 'react';
import { Calendar, Check, ExternalLink, Kanban, List, Sparkles } from 'lucide-react';
import { api, apiJson } from '../api/client.js';
import { ConsentDialog, EmptyState, LoadingSkeleton, PageHeader, StatusBadge, ToastStack } from '../components/UI.jsx';

const STATUSES = ['Saved', 'Preparing', 'Ready to Apply', 'Applied', 'Assessment', 'Interview Scheduled', 'Interview Completed', 'Offer Received', 'Rejected', 'Withdrawn'];
const WORKFLOW_STEPS = [
  ['job_selected', '1. Job Selected'],
  ['match_analyzed', '2. Match Analyzed'],
  ['resume_optimized', '3. Resume Optimized'],
  ['cover_letter', '4. Cover Letter'],
  ['answers_prepared', '5. App Answers'],
  ['user_review', '6. User Review'],
  ['submitted', '7. Manual Submit']
];

export function ApplicationsPage() {
  const [viewMode, setViewMode] = useState('table'); // table | kanban
  const [statusFilter, setStatusFilter] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ items: [], pagination: { page: 1, totalPages: 1, total: 0 } });
  const [selected, setSelected] = useState(null);
  const [history, setHistory] = useState([]);
  const [tone, setTone] = useState('Professional');
  const [consentOpen, setConsentOpen] = useState(false);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: '25' });
      if (statusFilter) params.set('status', statusFilter);
      if (query) params.set('q', query);
      const res = await api(`/applications?${params.toString()}`);
      setData(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, query]);

  useEffect(() => { load(); }, [load]);

  const openDetail = async (appId) => {
    try {
      const res = await api(`/applications/${appId}`);
      setSelected(res.application);
      setHistory(res.history || []);
      setTone(res.application.tone || 'Professional');
    } catch (err) {
      setError(err.message);
    }
  };

  const saveDetail = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      const res = await apiJson(`/applications/${selected._id}`, 'PUT', {
        notes: selected.notes,
        recruiterName: selected.recruiterName,
        recruiterEmail: selected.recruiterEmail,
        companyDetails: selected.companyDetails,
        interviewDate: selected.interviewDate || null,
        followUpDate: selected.followUpDate || null,
        reminderEnabled: selected.reminderEnabled,
        coverLetter: selected.coverLetter,
        recruiterMessage: selected.recruiterMessage,
        connectionRequest: selected.connectionRequest,
        hrEmail: selected.hrEmail,
        referralRequest: selected.referralRequest,
        tailoredTexts: selected.tailoredTexts,
        workflowStep: selected.workflowStep
      });
      setSelected((prev) => ({ ...prev, ...res.application }));
      setNotice('Application details and reminders saved.');
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const changeStatus = async (appId, newStatus, confirmed = false) => {
    if (newStatus === 'Applied' && !confirmed) {
      setConfirmSubmitOpen(true);
      return;
    }
    setBusy(true);
    try {
      const res = await apiJson(`/applications/${appId}/status`, 'PATCH', {
        status: newStatus,
        submissionConfirmed: confirmed
      });
      if (selected?._id === appId) {
        await openDetail(appId);
      }
      setNotice(`Application status updated to ${res.application.status}.`);
      setConfirmSubmitOpen(false);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const generateAIContent = async () => {
    if (!selected) return;
    setBusy(true);
    setError('');
    try {
      const res = await apiJson(`/applications/${selected._id}/generate`, 'POST', {
        aiDataConsent: true,
        tone
      });
      setSelected(res.application);
      setNotice('Personalized application kit generated in ' + tone + ' tone.');
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
      setConsentOpen(false);
    }
  };

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="APPLICATION WORKFLOW & TRACKER"
        title="My Applications"
        subtitle="Manage your pipeline in Kanban or Table view, generate tailored outreach, and confirm manual submissions."
        actions={
          <div className="tab-pills">
            <button type="button" className={`pill-btn ${viewMode === 'table' ? 'active' : ''}`} onClick={() => setViewMode('table')}><List size={14} /> Table</button>
            <button type="button" className={`pill-btn ${viewMode === 'kanban' ? 'active' : ''}`} onClick={() => setViewMode('kanban')}><Kanban size={14} /> Kanban</button>
          </div>
        }
      />

      <ToastStack error={error} notice={notice} onClearError={() => setError('')} onClearNotice={() => setNotice('')} />

      <div className="panel toolbar-row">
        <input placeholder="Search company, role, recruiter, notes..." value={query} onChange={(e) => { setQuery(e.target.value); setPage(1); }} />
        <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}>
          <option value="">All statuses</option>
          {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <span className="muted">{data.pagination.total} tracked</span>
      </div>

      {loading ? (
        <LoadingSkeleton rows={5} />
      ) : data.items.length === 0 ? (
        <div className="panel">
          <EmptyState title="No applications yet" detail="Save or start preparing an application from Discover Jobs or Job Matches." />
        </div>
      ) : viewMode === 'table' ? (
        <div className="panel table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Role & Company</th>
                <th>Status</th>
                <th>Workflow</th>
                <th>Interview / Follow-up</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((app) => (
                <tr key={app._id}>
                  <td>
                    <strong>{app.jobId?.title}</strong>
                    <div className="muted small-text">{app.jobId?.company} · {app.jobId?.location}</div>
                  </td>
                  <td><StatusBadge status={app.status} /></td>
                  <td><span className="chip">{app.workflowStep}</span></td>
                  <td className="small-text muted">
                    {app.interviewDate ? `Interview: ${new Date(app.interviewDate).toLocaleDateString()}` : app.followUpDate ? `Follow-up: ${new Date(app.followUpDate).toLocaleDateString()}` : '—'}
                  </td>
                  <td>
                    <button type="button" className="button secondary" onClick={() => openDetail(app._id)}>Open Workspace</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="kanban-board">
          {STATUSES.slice(0, 6).map((colStatus) => {
            const colItems = data.items.filter((i) => i.status === colStatus);
            return (
              <div key={colStatus} className="kanban-col">
                <div className="kanban-head"><strong>{colStatus}</strong><span>{colItems.length}</span></div>
                <div className="kanban-cards">
                  {colItems.map((app) => (
                    <button key={app._id} type="button" className="kanban-card" onClick={() => openDetail(app._id)}>
                      <strong>{app.jobId?.title}</strong>
                      <span>{app.jobId?.company}</span>
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {selected && (
        <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setSelected(null); }}>
          <div className="job-modal wide">
            <div className="modal-top">
              <div>
                <div className="eyebrow">GUIDED APPLICATION ASSISTANT</div>
                <h2>{selected.jobId?.title} — {selected.jobId?.company}</h2>
              </div>
              <button type="button" className="close-button" onClick={() => setSelected(null)}>×</button>
            </div>

            <div className="modal-content">
              <div className="workflow-stepper">
                {WORKFLOW_STEPS.map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    className={`step-pill ${selected.workflowStep === key ? 'active' : ''}`}
                    onClick={() => setSelected({ ...selected, workflowStep: key })}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="assistant-toolbar">
                <div className="btn-row">
                  <label className="inline-label">Tone
                    <select value={tone} onChange={(e) => setTone(e.target.value)}>
                      {['Professional', 'Friendly', 'Concise', 'Formal'].map((t) => <option key={t} value={t}>{t}</option>)}
                    </select>
                  </label>
                  <button type="button" className="button primary" disabled={busy} onClick={() => setConsentOpen(true)}>
                    <Sparkles size={14} /> Generate Full AI Application Kit
                  </button>
                </div>
                <div className="btn-row">
                  <select value={selected.status} onChange={(e) => changeStatus(selected._id, e.target.value)}>
                    {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                  {selected.status !== 'Applied' && (
                    <button type="button" className="button secondary" onClick={() => setConfirmSubmitOpen(true)}>
                      <Check size={14} /> I Submitted Manually
                    </button>
                  )}
                </div>
              </div>

              <div className="two-col-grid">
                <div>
                  <label>Cover Letter<textarea rows={6} value={selected.coverLetter || ''} onChange={(e) => setSelected({ ...selected, coverLetter: e.target.value })} /></label>
                  <label>Recruiter LinkedIn Message<textarea rows={3} value={selected.recruiterMessage || ''} onChange={(e) => setSelected({ ...selected, recruiterMessage: e.target.value })} /></label>
                  <label>LinkedIn Connection Request (≤300 chars)<textarea rows={2} value={selected.connectionRequest || ''} onChange={(e) => setSelected({ ...selected, connectionRequest: e.target.value })} /></label>
                  <label>HR Cold Email<textarea rows={4} value={selected.hrEmail || ''} onChange={(e) => setSelected({ ...selected, hrEmail: e.target.value })} /></label>
                  <label>Referral Request Message<textarea rows={3} value={selected.referralRequest || ''} onChange={(e) => setSelected({ ...selected, referralRequest: e.target.value })} /></label>
                </div>

                <div>
                  <label>Why should we hire you?<textarea rows={3} value={selected.tailoredTexts?.whyHireMe || ''} onChange={(e) => setSelected({ ...selected, tailoredTexts: { ...selected.tailoredTexts, whyHireMe: e.target.value } })} /></label>
                  <label>Tell me about yourself<textarea rows={3} value={selected.tailoredTexts?.tellMeAboutYourself || ''} onChange={(e) => setSelected({ ...selected, tailoredTexts: { ...selected.tailoredTexts, tellMeAboutYourself: e.target.value } })} /></label>
                  <label>Career Objective / Professional Summary<textarea rows={2} value={selected.tailoredTexts?.professionalSummary || ''} onChange={(e) => setSelected({ ...selected, tailoredTexts: { ...selected.tailoredTexts, professionalSummary: e.target.value } })} /></label>
                  <label>Expected Salary Response<textarea rows={2} value={selected.tailoredTexts?.expectedSalaryResponse || ''} onChange={(e) => setSelected({ ...selected, tailoredTexts: { ...selected.tailoredTexts, expectedSalaryResponse: e.target.value } })} /></label>
                  <label>Project Explanation<textarea rows={3} value={selected.tailoredTexts?.projectExplanation || ''} onChange={(e) => setSelected({ ...selected, tailoredTexts: { ...selected.tailoredTexts, projectExplanation: e.target.value } })} /></label>
                </div>
              </div>

              {selected.applicationAnswers?.length > 0 && (
                <div className="modal-section">
                  <h3>Application Form Answers</h3>
                  {selected.applicationAnswers.map((item, idx) => (
                    <div key={idx} className="qa-block">
                      <strong>{item.question}</strong>
                      <p>{item.answer}</p>
                    </div>
                  ))}
                </div>
              )}

              <div className="modal-section form-grid">
                <label>Recruiter Name<input value={selected.recruiterName || ''} onChange={(e) => setSelected({ ...selected, recruiterName: e.target.value })} /></label>
                <label>Recruiter Email<input value={selected.recruiterEmail || ''} onChange={(e) => setSelected({ ...selected, recruiterEmail: e.target.value })} /></label>
                <label>Interview Date<input type="datetime-local" value={selected.interviewDate ? new Date(selected.interviewDate).toISOString().slice(0, 16) : ''} onChange={(e) => setSelected({ ...selected, interviewDate: e.target.value })} /></label>
                <label>Follow-up Date<input type="datetime-local" value={selected.followUpDate ? new Date(selected.followUpDate).toISOString().slice(0, 16) : ''} onChange={(e) => setSelected({ ...selected, followUpDate: e.target.value })} /></label>
                <label className="span-two">Notes<textarea rows={2} value={selected.notes || ''} onChange={(e) => setSelected({ ...selected, notes: e.target.value })} /></label>
                <label className="check-inline"><input type="checkbox" checked={Boolean(selected.reminderEnabled)} onChange={(e) => setSelected({ ...selected, reminderEnabled: e.target.checked })} /> Enable reminder notification for follow-up date</label>
              </div>

              {history.length > 0 && (
                <div className="modal-section">
                  <h3><Calendar size={14} /> Application Timeline</h3>
                  <ul className="timeline-list">
                    {history.map((h) => (
                      <li key={h._id}><strong>{h.toStatus}</strong> — {h.note} <span className="muted">({new Date(h.createdAt).toLocaleString()})</span></li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div className="modal-footer">
              {(selected.jobId?.linkedinUrl || selected.jobId?.sourceUrl) ? (
                <a className="button secondary" href={selected.jobId.linkedinUrl || selected.jobId.sourceUrl} target="_blank" rel="noreferrer">
                  Open Original Listing <ExternalLink size={14} />
                </a>
              ) : <span className="muted">Manual submission required</span>}
              <button type="button" className="button primary" disabled={busy} onClick={saveDetail}>Save Changes</button>
            </div>
          </div>
        </div>
      )}

      <ConsentDialog
        open={consentOpen}
        title="Generate Tailored Application Materials?"
        description="NextStep sends your verified profile facts, active resume text, and this job description to the configured AI provider. Never fabricates skills or history."
        onCancel={() => setConsentOpen(false)}
        onConfirm={generateAIContent}
        busy={busy}
      />

      {confirmSubmitOpen && selected && (
        <div className="confirm-overlay" role="dialog" aria-modal="true">
          <div className="confirm-card compact">
            <button type="button" className="close-button" onClick={() => setConfirmSubmitOpen(false)}>×</button>
            <div className="confirm-icon green">✓</div>
            <h2>Confirm Manual Submission</h2>
            <p>NextStep never auto-submits applications. Confirm only if you personally submitted this application on the employer or LinkedIn portal.</p>
            <div className="confirm-buttons">
              <button type="button" className="button secondary" onClick={() => setConfirmSubmitOpen(false)}>Not yet</button>
              <button type="button" className="button primary" disabled={busy} onClick={() => changeStatus(selected._id, 'Applied', true)}>Yes, I submitted it</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
