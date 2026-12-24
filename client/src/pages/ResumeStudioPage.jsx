import React, { useCallback, useEffect, useState } from 'react';
import { Download, FileText, Sparkles, Trash2, Upload } from 'lucide-react';
import { api, apiJson } from '../api/client.js';
import { ConsentDialog, EmptyState, LoadingSkeleton, PageHeader, ToastStack } from '../components/UI.jsx';

export function ResumeStudioPage() {
  const [resumes, setResumes] = useState([]);
  const [selectedResume, setSelectedResume] = useState(null);
  const [versions, setVersions] = useState([]);
  const [activeVersion, setActiveVersion] = useState(null);
  const [jobs, setJobs] = useState([]);
  const [targetJobId, setTargetJobId] = useState('');
  const [consentOpen, setConsentOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [resData, jobsData] = await Promise.all([api('/resumes'), api('/jobs/discover?limit=40')]);
      const list = resData.resumes || [];
      setResumes(list);
      setJobs(jobsData.items || []);
      if (list.length > 0 && !selectedResume) {
        const detail = await api(`/resumes/${list[0]._id}`);
        setSelectedResume(detail.resume);
        setVersions(detail.versions || []);
        setActiveVersion(detail.versions?.[0] || null);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [selectedResume]);

  useEffect(() => { loadAll(); }, [loadAll]);

  const selectResume = async (id) => {
    try {
      const detail = await api(`/resumes/${id}`);
      setSelectedResume(detail.resume);
      setVersions(detail.versions || []);
      setActiveVersion(detail.versions?.[0] || null);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      const form = new FormData();
      form.append('resume', file);
      const res = await api('/resumes/upload', { method: 'POST', body: form });
      setNotice(`Uploaded "${res.resume.title}" (completeness score ${res.resume.atsReport?.overallScore || 0}/100).`);
      setSelectedResume(res.resume);
      await selectResume(res.resume._id);
      const listRes = await api('/resumes');
      setResumes(listRes.resumes || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  const runATS = async () => {
    if (!selectedResume) return;
    setBusy(true);
    try {
      const res = await apiJson(`/resumes/${selectedResume._id}/ats`, 'POST', { jobId: targetJobId || undefined });
      setSelectedResume({ ...selectedResume, atsReport: res.atsReport });
      setNotice('ATS structural & keyword analysis updated.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const generateTailored = async (useAI) => {
    if (!selectedResume || !targetJobId) {
      setError('Select both a resume and a target job first.');
      return;
    }
    setBusy(true);
    try {
      const res = await apiJson(`/resumes/${selectedResume._id}/tailor`, 'POST', {
        jobId: targetJobId,
        useAI,
        aiDataConsent: useAI
      });
      setNotice(`Created version v${res.version.versionNumber} tailored to target job.`);
      await selectResume(selectedResume._id);
      setActiveVersion(res.version);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
      setConsentOpen(false);
    }
  };

  const saveVersionEdits = async () => {
    if (!activeVersion) return;
    setBusy(true);
    try {
      const res = await apiJson(`/resumes/versions/${activeVersion._id}`, 'PUT', {
        title: activeVersion.title,
        content: activeVersion.content
      });
      setActiveVersion(res.version);
      setNotice('Resume version saved.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const deleteResume = async (id) => {
    setBusy(true);
    try {
      await api(`/resumes/${id}`, { method: 'DELETE' });
      setSelectedResume(null);
      setVersions([]);
      setActiveVersion(null);
      setNotice('Resume removed.');
      await loadAll();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (loading && resumes.length === 0) return <LoadingSkeleton rows={6} />;

  const ats = selectedResume?.atsReport;

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="RESUME INTELLIGENCE & BUILDER"
        title="Resume Studio"
        subtitle="Upload PDF or DOCX resumes, run transparent ATS keyword checks, and build factually grounded job-specific drafts."
        actions={
          <label className="button primary upload-button">
            <Upload size={15} /> Upload PDF / DOCX
            <input type="file" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={handleUpload} />
          </label>
        }
      />

      <ToastStack error={error} notice={notice} onClearError={() => setError('')} onClearNotice={() => setNotice('')} />

      {resumes.length === 0 ? (
        <div className="panel">
          <EmptyState title="No resumes uploaded yet" detail="Upload a PDF or DOCX resume to parse skills, run ATS completeness checks, and build tailored versions." />
        </div>
      ) : (
        <div className="studio-layout">
          <aside className="panel studio-sidebar">
            <h3>Your Resumes ({resumes.length})</h3>
            <div className="resume-list">
              {resumes.map((r) => (
                <div key={r._id} className={`resume-item ${selectedResume?._id === r._id ? 'active' : ''}`}>
                  <button type="button" className="resume-select-btn" onClick={() => selectResume(r._id)}>
                    <FileText size={15} />
                    <div>
                      <strong>{r.title}</strong>
                      <small>{r.isPrimary ? 'Primary · ' : ''}ATS {r.atsReport?.overallScore ?? '—'}/100</small>
                    </div>
                  </button>
                  <button type="button" className="icon-btn" title="Delete resume" onClick={() => deleteResume(r._id)}><Trash2 size={14} /></button>
                </div>
              ))}
            </div>

            {versions.length > 0 && (
              <div className="version-history">
                <h4>Version History</h4>
                {versions.map((v) => (
                  <button key={v._id} type="button" className={`version-chip ${activeVersion?._id === v._id ? 'active' : ''}`} onClick={() => setActiveVersion(v)}>
                    <strong>v{v.versionNumber} · {v.createdBy}</strong>
                    <small>{v.title}</small>
                  </button>
                ))}
              </div>
            )}
          </aside>

          <div className="studio-main">
            {selectedResume && (
              <section className="panel">
                <div className="panel-heading">
                  <div>
                    <h3>ATS & Structural Completeness Analyzer</h3>
                    <p className="muted">{ats?.disclaimer || 'Run analysis against any saved or discovered job.'}</p>
                  </div>
                  <div className="btn-row">
                    <select value={targetJobId} onChange={(e) => setTargetJobId(e.target.value)}>
                      <option value="">Select target job (optional)</option>
                      {jobs.map((j) => <option key={j._id} value={j._id}>{j.title} — {j.company}</option>)}
                    </select>
                    <button type="button" className="button secondary" disabled={busy} onClick={runATS}>Run ATS Check</button>
                    <button type="button" className="button secondary" disabled={busy || !targetJobId} onClick={() => generateTailored(false)}>Tailor (Deterministic)</button>
                    <button type="button" className="button primary" disabled={busy || !targetJobId} onClick={() => setConsentOpen(true)}><Sparkles size={14} /> Tailor with AI</button>
                  </div>
                </div>

                {ats && (
                  <div className="ats-grid">
                    <div className="ats-score-box">
                      <div className="score-ring large">{ats.overallScore}<small>/100</small></div>
                      <div className="ats-submetrics">
                        <span>Completeness: <strong>{ats.sectionCompletenessScore}%</strong></span>
                        <span>Formatting: <strong>{ats.formattingScore}%</strong></span>
                        <span>Keywords: <strong>{ats.keywordCoverageScore}%</strong></span>
                        <span>Words: <strong>{ats.wordCount}</strong></span>
                      </div>
                    </div>
                    <div>
                      <strong>Missing Job Keywords</strong>
                      <div className="skill-chips">
                        {ats.missingKeywords?.length ? ats.missingKeywords.map((k) => <span key={k} className="skill-chip miss">{k}</span>) : <span className="muted">No missing target keywords detected.</span>}
                      </div>
                      {ats.recommendations?.length > 0 && (
                        <ul className="ats-recs">{ats.recommendations.map((r, i) => <li key={i}>{r}</li>)}</ul>
                      )}
                    </div>
                  </div>
                )}
              </section>
            )}

            {activeVersion && (
              <section className="panel">
                <div className="panel-heading">
                  <div>
                    <h3>Resume Draft Editor & Export — v{activeVersion.versionNumber}</h3>
                    <p className="muted">Every generated claim is traced to your profile or original resume. Edit freely before exporting.</p>
                  </div>
                  <div className="btn-row">
                    <a className="button secondary" href={`/api/resumes/versions/${activeVersion._id}/export?format=pdf`}><Download size={14} /> Export PDF</a>
                    <a className="button secondary" href={`/api/resumes/versions/${activeVersion._id}/export?format=docx`}><Download size={14} /> Export DOCX</a>
                    <button type="button" className="button primary" disabled={busy} onClick={saveVersionEdits}>Save Draft</button>
                  </div>
                </div>

                <div className="form-grid">
                  <label className="span-two">Draft Title<input value={activeVersion.title || ''} onChange={(e) => setActiveVersion({ ...activeVersion, title: e.target.value })} /></label>
                  <label className="span-two">
                    Professional Summary
                    <textarea rows={3} value={activeVersion.content?.summary || ''} onChange={(e) => setActiveVersion({ ...activeVersion, content: { ...activeVersion.content, summary: e.target.value } })} />
                  </label>
                  <label className="span-two">
                    Skills (comma-separated)
                    <input value={(activeVersion.content?.skills || []).join(', ')} onChange={(e) => setActiveVersion({ ...activeVersion, content: { ...activeVersion.content, skills: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) } })} />
                  </label>
                </div>

                {activeVersion.changesMade?.length > 0 && (
                  <div className="trace-box">
                    <strong>Changes & Traceability</strong>
                    <ul>
                      {activeVersion.changesMade.map((c, i) => <li key={i}>{c}</li>)}
                      {(activeVersion.traceabilityNotes || []).map((t, i) => <li key={`t-${i}`}>{t}</li>)}
                    </ul>
                  </div>
                )}
              </section>
            )}
          </div>
        </div>
      )}

      <ConsentDialog
        open={consentOpen}
        title="Generate Factually Grounded AI Resume Draft?"
        description="NextStep sends your verified profile facts, parsed resume content, and the selected job description to the configured AI provider. Unverified skills are strictly filtered out."
        onCancel={() => setConsentOpen(false)}
        onConfirm={() => generateTailored(true)}
        busy={busy}
      />
    </div>
  );
}
