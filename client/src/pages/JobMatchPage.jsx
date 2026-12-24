import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowRight, CheckCircle2, ExternalLink, Sparkles, AlertTriangle } from 'lucide-react';
import { api, apiJson } from '../api/client.js';
import { ConsentDialog, EligibilityBadge, EmptyState, LoadingSkeleton, PageHeader, ToastStack } from '../components/UI.jsx';

export function JobMatchPage() {
  const { jobId } = useParams();
  const navigate = useNavigate();
  const [jobsList, setJobsList] = useState([]);
  const [job, setJob] = useState(null);
  const [match, setMatch] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [consentOpen, setConsentOpen] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    if (!jobId) {
      api('/jobs/discover?limit=30&sort=relevance')
        .then((d) => active && setJobsList(d.items || []))
        .catch((e) => active && setError(e.message))
        .finally(() => active && setLoading(false));
      return () => { active = false; };
    }

    api(`/jobs/${jobId}`)
      .then(async (d) => {
        if (!active) return;
        setJob(d.job);
        if (d.jobMatch) {
          setMatch(d.jobMatch);
        } else {
          const m = await apiJson(`/jobs/${jobId}/match`, 'POST', {});
          if (active) setMatch(m.jobMatch);
        }
      })
      .catch((e) => active && setError(e.message))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [jobId]);

  const recomputeMatch = async (useSemanticAI = false) => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await apiJson(`/jobs/${jobId}/match`, 'POST', {
        useSemanticAI,
        aiDataConsent: useSemanticAI
      });
      setMatch(res.jobMatch);
      setNotice(useSemanticAI ? 'Semantic AI match analysis updated.' : 'Match breakdown refreshed.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
      setConsentOpen(false);
    }
  };

  const startApplication = async () => {
    setBusy(true);
    try {
      await apiJson('/applications', 'POST', { jobId, status: 'Preparing' });
      navigate('/applications');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <LoadingSkeleton rows={6} />;

  if (!jobId) {
    return (
      <div className="page-stack">
        <PageHeader
          eyebrow="EXPLAINABLE JOB MATCHING"
          title="Job Match Analysis"
          subtitle="Select any job to inspect its 8-dimension score breakdown, mandatory eligibility checks, and skill gaps."
        />
        {error && <div className="alert error-alert">{error}</div>}
        {jobsList.length === 0 ? (
          <div className="panel">
            <EmptyState
              title="No jobs analyzed yet"
              detail="Add or discover a job first to inspect your match breakdown."
              actionLabel="Discover Jobs"
              onAction={() => navigate('/discover')}
            />
          </div>
        ) : (
          <div className="cards-list">
            {jobsList.map((j) => (
              <div key={j._id} className="panel match-list-row" onClick={() => navigate(`/matches/${j._id}`)}>
                <div>
                  <strong>{j.title}</strong>
                  <p className="muted">{j.company} · {j.location}</p>
                </div>
                <div className="match-list-right">
                  {j.computedMatch && <EligibilityBadge status={j.computedMatch.eligibilityStatus} />}
                  <div className="match-number">{j.computedMatch?.overallScore ?? j.recommendationScore ?? 0}<small>%</small></div>
                  <ArrowRight size={16} />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  const breakdownEntries = Object.values(match?.breakdown || {});

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="JOB MATCH ANALYSIS"
        title={job?.title || 'Job Match'}
        subtitle={`${job?.company || ''} · ${job?.location || ''} · ${job?.workMode || ''} · ${job?.employmentType || ''}`}
        actions={
          <div className="btn-row">
            <button type="button" className="button secondary" disabled={busy} onClick={() => recomputeMatch(false)}>Recalculate</button>
            <button type="button" className="button secondary" disabled={busy} onClick={() => setConsentOpen(true)}><Sparkles size={14} /> Semantic AI Match</button>
            <button type="button" className="button primary" disabled={busy} onClick={startApplication}>Prepare Application →</button>
          </div>
        }
      />

      <ToastStack error={error} notice={notice} onClearError={() => setError('')} onClearNotice={() => setNotice('')} />

      {match && (
        <>
          <div className="panel match-hero">
            <div className="score-ring large">{match.overallScore}<small>%</small></div>
            <div className="match-hero-info">
              <div className="match-badges-row">
                <EligibilityBadge status={match.eligibilityStatus} />
                <span className="chip">Skill match: {match.skillMatchPercentage ?? 0}%</span>
                <span className="chip">Experience: {match.experienceCheck?.label || 'Reviewed'}</span>
              </div>
              {match.eligibilityStatus === 'Not Eligible' && (
                <div className="warning-note">
                  <AlertTriangle size={14} /> Mandatory eligibility check failed — review Education, Graduation Year, or Experience requirements below regardless of skill overlap.
                </div>
              )}
              {match.semanticAnalysis?.alignmentSummary && (
                <p className="semantic-summary">{match.semanticAnalysis.alignmentSummary}</p>
              )}
            </div>
            {(job?.linkedinUrl || job?.sourceUrl) && (
              <a className="button secondary" href={job.linkedinUrl || job.sourceUrl} target="_blank" rel="noreferrer">
                Original Listing <ExternalLink size={14} />
              </a>
            )}
          </div>

          <div className="two-col-grid">
            <section className="panel">
              <h3>Weighted Parameter Breakdown</h3>
              <p className="muted">Weights are configurable in Profile & Settings and automatically normalized across available fields.</p>
              <div className="breakdown-list">
                {breakdownEntries.map((dim) => (
                  <div key={dim.label} className="breakdown-row">
                    <div className="breakdown-top">
                      <span>{dim.label} <small className="muted">(weight {dim.normalizedWeight}%)</small></span>
                      <strong>{dim.available ? `${dim.score}%` : 'Unavailable'}</strong>
                    </div>
                    <div className="bar-track">
                      <div className="bar-fill" style={{ width: `${dim.available ? dim.score : 0}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="panel">
              <h3>Eligibility Checks</h3>
              <div className="check-list">
                <div className="check-item"><strong>Education / Degree</strong><p>{match.educationCheck?.reason}</p></div>
                <div className="check-item"><strong>Graduation Year</strong><p>{match.graduationYearCheck?.reason}</p></div>
                <div className="check-item"><strong>Experience</strong><p>{match.experienceCheck?.reason}</p></div>
                <div className="check-item"><strong>Location Fit</strong><p>{match.locationCheck?.reason}</p></div>
                <div className="check-item"><strong>Project Relevance</strong><p>{match.projectRelevance?.reason}</p></div>
              </div>
            </section>
          </div>

          <div className="two-col-grid">
            <section className="panel">
              <h3>Skills Assessment</h3>
              <div className="skill-group">
                <strong>Matched Skills ({match.matchedSkills?.length || 0})</strong>
                <div className="skill-chips">{match.matchedSkills?.length ? match.matchedSkills.map((s) => <span key={s} className="skill-chip pass">{s}</span>) : <span className="muted">None detected</span>}</div>
              </div>
              <div className="skill-group">
                <strong>Missing Required Skills ({match.missingSkills?.length || 0})</strong>
                <div className="skill-chips">{match.missingSkills?.length ? match.missingSkills.map((s) => <span key={s} className="skill-chip miss">{s}</span>) : <span className="muted">No missing required skills</span>}</div>
              </div>
              {match.transferableSkills?.length > 0 && (
                <div className="skill-group">
                  <strong>Transferable Skills</strong>
                  <ul>{match.transferableSkills.map((t) => <li key={t}>{t}</li>)}</ul>
                </div>
              )}
            </section>

            <section className="panel">
              <h3>Strengths, Weaknesses & Next Steps</h3>
              <div className="skill-group">
                <strong>Strengths</strong>
                <ul>{(match.strengths || []).map((s, i) => <li key={i}><CheckCircle2 size={12} color="#38a169" /> {s}</li>)}</ul>
              </div>
              <div className="skill-group">
                <strong>Weaknesses / Gaps</strong>
                <ul>{(match.weaknesses || []).map((w, i) => <li key={i}>{w}</li>)}</ul>
              </div>
              <div className="skill-group">
                <strong>Improvement Suggestions</strong>
                <ul>{(match.improvementSuggestions || []).map((s, i) => <li key={i}>{s}</li>)}</ul>
              </div>
              {match.recommendedResources?.length > 0 && (
                <div className="skill-group">
                  <strong>Verified Learning Resources</strong>
                  <ul className="resource-links">
                    {match.recommendedResources.flatMap((r) => r.resources.map((res) => (
                      <li key={res.url}><a href={res.url} target="_blank" rel="noreferrer">{r.skill}: {res.title} ↗</a></li>
                    )))}
                  </ul>
                </div>
              )}
            </section>
          </div>
        </>
      )}

      <ConsentDialog
        open={consentOpen}
        title="Run Semantic AI Job Match?"
        description="NextStep will send this job description plus your non-sensitive profile skills, education, projects, and active resume excerpt to the configured AI provider."
        onCancel={() => setConsentOpen(false)}
        onConfirm={() => recomputeMatch(true)}
        busy={busy}
      />
    </div>
  );
}
