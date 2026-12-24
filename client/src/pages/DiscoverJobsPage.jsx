import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bookmark, BookmarkCheck, ExternalLink, RefreshCw, Sparkles, Star } from 'lucide-react';
import { api, apiJson } from '../api/client.js';
import { EmptyState, LoadingSkeleton, PageHeader, ToastStack } from '../components/UI.jsx';

export function DiscoverJobsPage() {
  const navigate = useNavigate();
  const [tab, setTab] = useState('browse'); // browse | analyze | recent | sources
  const [filters, setFilters] = useState({
    q: '',
    title: '',
    company: '',
    skill: '',
    location: '',
    workMode: 'all',
    employmentType: 'all',
    fresherOnly: false,
    graduationYear: '',
    source: 'all',
    postedWithinDays: '',
    minSalary: '',
    sort: 'recent',
    savedOnly: false,
    bookmarkedOnly: false,
    page: 1
  });
  const [jobsData, setJobsData] = useState({ items: [], pagination: { page: 1, totalPages: 1, total: 0 } });
  const [recentViews, setRecentViews] = useState([]);
  const [sources, setSources] = useState([]);
  const [analyzeForm, setAnalyzeForm] = useState({
    title: '', company: '', location: '', linkedinUrl: '', workMode: 'unspecified', employmentType: 'full-time', salaryText: '', description: ''
  });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadJobs = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      Object.entries(filters).forEach(([k, v]) => {
        if (v !== '' && v !== false && v !== 'all') params.set(k, String(v));
      });
      const res = await api(`/jobs/discover?${params.toString()}`);
      setJobsData(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    loadJobs();
  }, [loadJobs]);

  useEffect(() => {
    api('/jobs/sources').then((d) => setSources(d.sources || [])).catch(() => {});
    api('/jobs/recent-views').then((d) => setRecentViews(d.items || [])).catch(() => {});
  }, []);

  const toggleSave = async (job, field) => {
    try {
      const nextVal = !job[field];
      await apiJson(`/jobs/${job._id}/save`, 'POST', { [field]: nextVal });
      setNotice(nextVal ? `Job ${field === 'isSaved' ? 'saved' : 'bookmarked'}.` : 'Updated.');
      await loadJobs();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleAnalyzeSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await apiJson('/jobs/analyze', 'POST', analyzeForm);
      if (res.duplicate) {
        setNotice('Duplicate listing detected — opened your existing analyzed record.');
      } else {
        setNotice('Job analyzed and scored against your profile.');
      }
      navigate(`/matches/${res.job._id}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const syncSource = async (sourceId) => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await apiJson(`/jobs/sources/${sourceId}/sync`, 'POST', {});
      setNotice(`Synced ${res.source.name}: ${res.ingested} new job(s), ${res.skippedDuplicates} duplicate(s) skipped.`);
      const srcData = await api('/jobs/sources');
      setSources(srcData.sources || []);
      await loadJobs();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="JOB DISCOVERY ENGINE"
        title="Discover & Analyze Jobs"
        subtitle="Filter jobs from authorized feeds or paste a LinkedIn listing to evaluate eligibility and match score."
        actions={
          <div className="tab-pills">
            <button type="button" className={`pill-btn ${tab === 'browse' ? 'active' : ''}`} onClick={() => setTab('browse')}>Discover ({jobsData.pagination.total})</button>
            <button type="button" className={`pill-btn ${tab === 'analyze' ? 'active' : ''}`} onClick={() => setTab('analyze')}>+ Paste LinkedIn / JD</button>
            <button type="button" className={`pill-btn ${tab === 'recent' ? 'active' : ''}`} onClick={() => setTab('recent')}>Recently Viewed</button>
            <button type="button" className={`pill-btn ${tab === 'sources' ? 'active' : ''}`} onClick={() => setTab('sources')}>Job Feeds</button>
          </div>
        }
      />

      <ToastStack error={error} notice={notice} onClearError={() => setError('')} onClearNotice={() => setNotice('')} />

      {tab === 'browse' && (
        <>
          <div className="panel filter-panel">
            <div className="filter-grid">
              <input placeholder="Keyword search (title, company, skills)" value={filters.q} onChange={(e) => setFilters({ ...filters, q: e.target.value, page: 1 })} />
              <input placeholder="Company" value={filters.company} onChange={(e) => setFilters({ ...filters, company: e.target.value, page: 1 })} />
              <input placeholder="Skills (e.g. React, SQL)" value={filters.skill} onChange={(e) => setFilters({ ...filters, skill: e.target.value, page: 1 })} />
              <input placeholder="Location" value={filters.location} onChange={(e) => setFilters({ ...filters, location: e.target.value, page: 1 })} />
              <select value={filters.workMode} onChange={(e) => setFilters({ ...filters, workMode: e.target.value, page: 1 })}>
                <option value="all">All work modes</option>
                <option value="remote">Remote</option>
                <option value="hybrid">Hybrid</option>
                <option value="onsite">On-site</option>
              </select>
              <select value={filters.employmentType} onChange={(e) => setFilters({ ...filters, employmentType: e.target.value, page: 1 })}>
                <option value="all">All types</option>
                <option value="full-time">Full-time</option>
                <option value="internship">Internship</option>
                <option value="contract">Contract</option>
              </select>
              <select value={filters.postedWithinDays} onChange={(e) => setFilters({ ...filters, postedWithinDays: e.target.value, page: 1 })}>
                <option value="">Any posting date</option>
                <option value="1">Last 24 hours</option>
                <option value="7">Last 7 days</option>
                <option value="30">Last 30 days</option>
              </select>
              <select value={filters.sort} onChange={(e) => setFilters({ ...filters, sort: e.target.value })}>
                <option value="recent">Sort: Newest first</option>
                <option value="relevance">Sort: Best relevance</option>
                <option value="oldest">Sort: Oldest first</option>
              </select>
              <input type="number" placeholder="Graduation year (e.g. 2026)" value={filters.graduationYear} onChange={(e) => setFilters({ ...filters, graduationYear: e.target.value, page: 1 })} />
              <select value={filters.source} onChange={(e) => setFilters({ ...filters, source: e.target.value, page: 1 })}>
                <option value="all">All sources</option>
                {sources.map((s) => <option key={s.slug} value={s.slug}>{s.name}</option>)}
              </select>
            </div>
            <div className="filter-toggles">
              <label className="check-inline"><input type="checkbox" checked={filters.fresherOnly} onChange={(e) => setFilters({ ...filters, fresherOnly: e.target.checked, page: 1 })} /> Fresher / Entry-level only</label>
              <label className="check-inline"><input type="checkbox" checked={filters.savedOnly} onChange={(e) => setFilters({ ...filters, savedOnly: e.target.checked, page: 1 })} /> Saved only</label>
              <label className="check-inline"><input type="checkbox" checked={filters.bookmarkedOnly} onChange={(e) => setFilters({ ...filters, bookmarkedOnly: e.target.checked, page: 1 })} /> Bookmarked only</label>
            </div>
          </div>

          {loading ? (
            <LoadingSkeleton rows={5} />
          ) : jobsData.items.length === 0 ? (
            <div className="panel">
              <EmptyState
                title="No jobs matched your filters"
                detail="Try clearing filters, syncing an authorized job feed in Job Feeds, or pasting a LinkedIn job description."
                actionLabel="Paste a LinkedIn Job"
                onAction={() => setTab('analyze')}
              />
            </div>
          ) : (
            <div className="cards-list">
              {jobsData.items.map((job) => (
                <article key={job._id} className="panel job-card">
                  <div className="job-card-main">
                    <div className="company-monogram">{(job.company || 'J').slice(0, 1).toUpperCase()}</div>
                    <div className="job-card-body">
                      <div className="job-card-title-row">
                        <h3>{job.title}</h3>
                        <span className="chip">{job.workMode || 'unspecified'}</span>
                        <span className="chip">{job.employmentType || 'full-time'}</span>
                        {job.experienceLevel && job.experienceLevel !== 'unspecified' && <span className="chip accent">{job.experienceLevel}</span>}
                      </div>
                      <p className="muted">{job.company} · {job.location} · Source: {job.source}</p>
                      {job.requiredSkills?.length > 0 && (
                        <div className="skill-chips">
                          {job.requiredSkills.slice(0, 7).map((s) => <span key={s} className="skill-chip">{s}</span>)}
                        </div>
                      )}
                      {job.recommendationReasons?.length > 0 && (
                        <div className="why-rec"><Sparkles size={13} /> {job.recommendationReasons.join(' · ')}</div>
                      )}
                    </div>
                  </div>
                  <div className="job-card-actions">
                    <button type="button" className="icon-btn" title="Save job" onClick={() => toggleSave(job, 'isSaved')}>
                      <Star size={16} fill={job.isSaved ? '#6657e8' : 'none'} color={job.isSaved ? '#6657e8' : '#737b8f'} />
                    </button>
                    <button type="button" className="icon-btn" title="Bookmark" onClick={() => toggleSave(job, 'isBookmarked')}>
                      {job.isBookmarked ? <BookmarkCheck size={16} color="#6657e8" /> : <Bookmark size={16} color="#737b8f" />}
                    </button>
                    {(job.linkedinUrl || job.sourceUrl) && (
                      <a className="icon-btn" href={job.linkedinUrl || job.sourceUrl} target="_blank" rel="noreferrer" title="Original source">
                        <ExternalLink size={16} />
                      </a>
                    )}
                    <button type="button" className="button primary" onClick={() => navigate(`/matches/${job._id}`)}>
                      Match Analysis →
                    </button>
                  </div>
                </article>
              ))}

              <div className="pagination-row">
                <span className="muted">Page {jobsData.pagination.page} of {jobsData.pagination.totalPages}</span>
                <div className="btn-row">
                  <button type="button" className="button secondary" disabled={!jobsData.pagination.hasPrevPage} onClick={() => setFilters({ ...filters, page: filters.page - 1 })}>Previous</button>
                  <button type="button" className="button secondary" disabled={!jobsData.pagination.hasNextPage} onClick={() => setFilters({ ...filters, page: filters.page + 1 })}>Next</button>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {tab === 'analyze' && (
        <form className="panel form-card" onSubmit={handleAnalyzeSubmit}>
          <h3>Analyze a LinkedIn or Employer Job Description</h3>
          <p className="muted">NextStep never scrapes LinkedIn or asks for credentials. Paste the description you want evaluated.</p>
          <div className="form-grid">
            <label>Job Title<input required value={analyzeForm.title} onChange={(e) => setAnalyzeForm({ ...analyzeForm, title: e.target.value })} placeholder="e.g. Junior Software Engineer" /></label>
            <label>Company<input value={analyzeForm.company} onChange={(e) => setAnalyzeForm({ ...analyzeForm, company: e.target.value })} placeholder="Company name" /></label>
            <label>Location<input value={analyzeForm.location} onChange={(e) => setAnalyzeForm({ ...analyzeForm, location: e.target.value })} placeholder="e.g. Bengaluru / Remote" /></label>
            <label>Original LinkedIn Jobs URL (optional)<input type="url" value={analyzeForm.linkedinUrl} onChange={(e) => setAnalyzeForm({ ...analyzeForm, linkedinUrl: e.target.value })} placeholder="https://www.linkedin.com/jobs/view/..." /></label>
            <label>Work Mode<select value={analyzeForm.workMode} onChange={(e) => setAnalyzeForm({ ...analyzeForm, workMode: e.target.value })}><option value="unspecified">Auto-detect</option><option value="remote">Remote</option><option value="hybrid">Hybrid</option><option value="onsite">On-site</option></select></label>
            <label>Employment Type<select value={analyzeForm.employmentType} onChange={(e) => setAnalyzeForm({ ...analyzeForm, employmentType: e.target.value })}><option value="full-time">Full-time</option><option value="internship">Internship</option><option value="contract">Contract</option></select></label>
          </div>
          <label>
            Full Job Description
            <textarea required minLength={50} rows={9} value={analyzeForm.description} onChange={(e) => setAnalyzeForm({ ...analyzeForm, description: e.target.value })} placeholder="Paste the full job description (minimum 50 characters)..." />
          </label>
          <div className="form-bottom">
            <span className="muted">Duplicate listings are detected automatically via content fingerprint.</span>
            <button type="submit" className="button primary" disabled={busy}>{busy ? 'Analyzing…' : 'Analyze & Score Job →'}</button>
          </div>
        </form>
      )}

      {tab === 'recent' && (
        <div className="panel">
          <h3>Recently Viewed Jobs</h3>
          {recentViews.length === 0 ? (
            <EmptyState title="No recently viewed jobs" detail="Open any job match detail to build your viewing history." />
          ) : (
            <div className="recent-list">
              {recentViews.map((j) => (
                <button key={j._id} type="button" className="recent-job" onClick={() => navigate(`/matches/${j._id}`)}>
                  <div className="recent-info">
                    <strong>{j.title}</strong>
                    <span>{j.company} · Viewed {new Date(j.lastViewedAt).toLocaleString()}</span>
                  </div>
                  <span className="text-button">Open →</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'sources' && (
        <div className="cards-list">
          {sources.map((src) => (
            <div key={src._id} className="panel source-row">
              <div>
                <strong>{src.name}</strong>
                <p className="muted">Provider: {src.providerType} · Status: {src.lastSyncStatus} · Jobs ingested: {src.jobsIngestedCount}</p>
                {src.errorMessage && <small className="error-text">{src.errorMessage}</small>}
              </div>
              {src.providerType !== 'manual_linkedin' && (
                <button type="button" className="button secondary" disabled={busy || !src.isEnabled} onClick={() => syncSource(src._id)}>
                  <RefreshCw size={14} /> {src.isEnabled ? 'Sync Feed' : 'Requires Config'}
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
