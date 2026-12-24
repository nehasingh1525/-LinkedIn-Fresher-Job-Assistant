import React, { useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';

const fields = [
  ['fullName', 'Full name'], ['email', 'Email'], ['phone', 'Phone'], ['college', 'College'],
  ['degree', 'Degree'], ['branch', 'Branch'], ['graduationYear', 'Graduation year'],
  ['score', 'CGPA / percentage'], ['technicalSkills', 'Technical skills'], ['programmingLanguages', 'Programming languages'],
  ['projects', 'Projects'], ['preferredRoles', 'Preferred job roles'], ['preferredLocations', 'Preferred locations'],
  ['expectedSalary', 'Expected salary']
];
const emptyProfile = Object.fromEntries(fields.map(([key]) => [key, '']));
const statusOptions = ['New Job', 'Matched', 'Ready to Apply', 'Waiting for Confirmation', 'Application Submitted', 'Interview Scheduled', 'Rejected', 'Skipped', 'Selected'];

async function api(path, options = {}) {
  const response = await fetch(`/api${path}`, { credentials: 'include', ...options });
  const body = response.headers.get('content-type')?.includes('application/json') ? await response.json() : null;
  if (!response.ok) throw new Error(body?.error || `Request failed (${response.status}).`);
  return body;
}

function App() {
  const [user, setUser] = useState(null);
  const [page, setPage] = useState('Dashboard');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [profile, setProfile] = useState(emptyProfile);
  const [jobs, setJobs] = useState([]);
  const [stats, setStats] = useState({});
  const [authMode, setAuthMode] = useState('login');
  const [selectedJob, setSelectedJob] = useState(null);
  const [resumeUrl, setResumeUrl] = useState('');

  const loadApp = useCallback(async () => {
    const [me, profileData, jobData, dashboard] = await Promise.all([
      api('/auth/me'), api('/profile'), api('/jobs'), api('/dashboard')
    ]);
    setUser(me.user);
    setProfile({ ...emptyProfile, ...profileData.profile });
    setJobs(jobData.jobs);
    setStats(dashboard.stats);
  }, []);

  useEffect(() => {
    loadApp().catch((reason) => {
      if (!reason.message.includes('sign in') && !reason.message.includes('session')) setError(reason.message);
    });
  }, [loadApp]);

  const refresh = async () => {
    const [jobData, dashboard] = await Promise.all([api('/jobs'), api('/dashboard')]);
    setJobs(jobData.jobs);
    setStats(dashboard.stats);
  };

  const run = async (operation, successMessage = '') => {
    setBusy(true); setError(''); setNotice('');
    try {
      await operation();
      if (successMessage) setNotice(successMessage);
    } catch (reason) {
      setError(reason.message);
    } finally { setBusy(false); }
  };

  useEffect(() => {
    if (!user || !profile.resumeName) { setResumeUrl(''); return; }
    let objectUrl;
    fetch('/api/profile/resume', { credentials: 'include' }).then((response) => {
      if (!response.ok) throw new Error('Resume preview is unavailable.');
      return response.blob();
    }).then((blob) => {
      objectUrl = URL.createObjectURL(blob);
      setResumeUrl(objectUrl);
    }).catch(() => setResumeUrl(''));
    return () => { if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [user, profile.resumeName]);

  if (!user) return <AuthScreen mode={authMode} setMode={setAuthMode} error={error} run={run} setUser={setUser} setProfile={setProfile} />;

  const updateProfile = (key, value) => setProfile((old) => ({ ...old, [key]: value }));
  const nav = ['Dashboard', 'Job search', 'Application tracker', 'Profile', 'Settings'];

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><span className="brand-mark">N</span><span>nextstep<span className="brand-dot">.</span><small>FRESHER JOB ASSISTANT</small></span></div>
      <div className="sidebar-label">WORKSPACE</div>
      <nav>{nav.map((item, index) => <button key={item} className={`nav-item ${page === item ? 'active' : ''}`} onClick={() => { setPage(item); setError(''); setNotice(''); }}>
        <span className="nav-icon">{['◫', '⌕', '▤', '◉', '⚙'][index]}</span>{item}
        {item === 'Application tracker' && jobs.length > 0 && <span className="nav-count">{jobs.length}</span>}
      </button>)}</nav>
      <div className="sidebar-bottom"><div className="help-box"><div className="help-icon">✦</div><strong>Stay in control</strong><p>Every application opens for your review. You submit it yourself.</p></div>
        <div className="user-chip"><div className="avatar">{(profile.fullName || user.email).slice(0, 1).toUpperCase()}</div><div className="user-meta"><strong>{profile.fullName || 'Your profile'}</strong><small>{user.email}</small></div><button title="Sign out" onClick={() => run(async () => { await api('/auth/logout', { method: 'POST' }); setUser(null); })}>↗</button></div>
      </div>
    </aside>
    <main className="main-area">
      <header className="topbar"><div><span className="crumb">Workspace</span><span className="crumb-sep">/</span><strong>{page}</strong></div><div className="top-actions"><span className="safe-pill"><i /> Manual apply mode</span><div className="avatar small">{(profile.fullName || user.email).slice(0, 1).toUpperCase()}</div></div></header>
      <div className="page-content">
        {error && !selectedJob && <div className="alert error-alert">{error}<button onClick={() => setError('')}>×</button></div>}
        {notice && !selectedJob && <div className="alert success-alert">{notice}<button onClick={() => setNotice('')}>×</button></div>}
        {page === 'Dashboard' && <Dashboard stats={stats} jobs={jobs} setPage={setPage} openJob={setSelectedJob} />}
        {page === 'Job search' && <JobSearch busy={busy} run={run} refresh={refresh} jobs={jobs} openJob={setSelectedJob} />}
        {page === 'Application tracker' && <Tracker jobs={jobs} refresh={refresh} run={run} openJob={setSelectedJob} />}
        {page === 'Profile' && <Profile profile={profile} updateProfile={updateProfile} busy={busy} run={run} reload={loadApp} resumeUrl={resumeUrl} />}
        {page === 'Settings' && <Settings />}
      </div>
    </main>
    {selectedJob && <JobModal job={selectedJob} close={() => setSelectedJob(null)} refresh={refresh} run={run} busy={busy} resumeUrl={resumeUrl} error={error} notice={notice} />}
  </div>;
}

function AuthScreen({ mode, setMode, error, run, setUser, setProfile }) {
  const [form, setForm] = useState({ fullName: '', email: '', password: '' });
  const submit = (event) => {
    event.preventDefault();
    run(async () => {
      const result = await api(`/auth/${mode === 'login' ? 'login' : 'register'}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form)
      });
      setUser(result.user); setProfile({ ...emptyProfile, ...result.user.profile });
    });
  };
  return <div className="auth-page"><div className="auth-visual"><div className="brand light"><span className="brand-mark">N</span><span>nextstep<span className="brand-dot">.</span></span></div><div className="visual-copy"><div className="eyebrow">YOUR FIRST ROLE STARTS HERE</div><h1>Make your next<br />move <em>count.</em></h1><p>A thoughtful job search companion, built specifically for fresh graduates.</p><div className="visual-stats"><div><strong>100%</strong><span>your call</span></div><div><strong>0</strong><span>auto-submits</span></div><div><strong>1:1</strong><span>job matching</span></div></div></div><div className="visual-footer">LINKEDIN JOBS ONLY <span>·</span> YOU REVIEW. YOU APPLY.</div></div>
    <div className="auth-form-side"><form className="auth-card" onSubmit={submit}><div className="eyebrow">{mode === 'login' ? 'WELCOME BACK' : 'GET STARTED'}</div><h2>{mode === 'login' ? 'Sign in to NextStep' : 'Create your account'}</h2><p className="muted">{mode === 'login' ? 'Pick up where your job search left off.' : 'Create a private space for your job search.'}</p>
      {mode === 'register' && <label>Full name<input required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} placeholder="e.g. Aanya Sharma" /></label>}
      <label>Email address<input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="you@example.com" /></label>
      <label>Password<input required type="password" minLength="10" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="At least 10 characters" /></label>
      {error && <div className="form-error">{error}</div>}
      <button className="button primary full" type="submit">Continue <span>→</span></button>
      <p className="auth-switch">{mode === 'login' ? 'New to NextStep?' : 'Already have an account?'} <button type="button" onClick={() => setMode(mode === 'login' ? 'register' : 'login')}>{mode === 'login' ? 'Create an account' : 'Sign in'}</button></p>
      <div className="privacy-note">🔒 Your account is private. We never ask for LinkedIn credentials.</div>
    </form></div>
  </div>;
}

function Dashboard({ stats, jobs, setPage, openJob }) {
  const statTiles = [
    ['Jobs found', stats.totalJobs || 0, 'Across your search history', '♧', 'blue'],
    ['Daily recommendations', stats.dailyRecommendations || 0, 'Relevant jobs added today', '✦', 'purple'],
    ['Relevant matches', stats.relevantJobs || 0, '50% match score or higher', '⌁', 'green'],
    ['High match', stats.highMatchJobs || 0, '80% match score or higher', '✦', 'purple'],
    ['Applications sent', stats.applicationsSubmitted || 0, 'Confirmed by you', '↗', 'orange']
  ];
  const interviews = stats.interviews || 0;
  return <><div className="welcome-row"><div><div className="eyebrow">YOUR CAREER, YOUR PACE</div><h1>Good to see you<span className="brand-dot">.</span></h1><p className="muted">A clearer view of your fresher job search starts here.</p></div><button className="button primary" onClick={() => setPage('Job search')}>＋ Add a job <span>→</span></button></div>
    <section className="stat-grid">{statTiles.map(([label, value, caption, icon, color]) => <div className="stat-card" key={label}><div className={`stat-icon ${color}`}>{icon}</div><div className="stat-label">{label}</div><strong className="stat-value">{value}</strong><div className="stat-caption">{caption}</div></div>)}</section>
    <div className="dash-columns"><section className="panel recent-panel"><div className="panel-heading"><div><h3>Recent job activity</h3><p>Your latest jobs and match scores</p></div><button className="text-button" onClick={() => setPage('Application tracker')}>View tracker →</button></div>
      {jobs.length ? <div className="recent-list">{jobs.slice(0, 5).map((job) => <button className="recent-job" key={job._id} onClick={() => openJob(job)}><div className="company-monogram">{job.company?.slice(0, 1).toUpperCase() || 'J'}</div><div className="recent-info"><strong>{job.title}</strong><span>{job.company} · {job.location}</span></div><div className="match-number">{job.match?.score || 0}<small>%</small></div><span className={`status-tag ${statusClass(job.status)}`}>{job.status}</span></button>)}</div> : <EmptyState title="No jobs in your workspace yet" detail="Add a LinkedIn job link or paste a description to get your first match." action="Search jobs" onClick={() => setPage('Job search')} />}
    </section><aside className="panel progress-panel"><div className="panel-heading"><div><h3>Your search pulse</h3><p>Application activity at a glance</p></div><span className="pulse-icon">✦</span></div><div className="pulse-row"><span>Interviews</span><strong>{interviews}</strong></div><div className="pulse-row"><span>Rejections</span><strong>{stats.rejections || 0}</strong></div><div className="pulse-row"><span>Applications submitted</span><strong>{stats.applicationsSubmitted || 0}</strong></div><div className="pulse-tip"><strong>One step at a time.</strong><p>Review each opportunity carefully. Your applications are never sent automatically.</p></div></aside></div>
  </>;
}

function JobSearch({ busy, run, refresh, jobs, openJob }) {
  const [form, setForm] = useState({ title: '', company: '', location: '', linkedinUrl: '', description: '' });
  const submit = (event) => {
    event.preventDefault();
    run(async () => {
      const result = await api('/jobs/analyze', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) });
      await refresh();
      if (result.duplicate) throw new Error('This job is already in your search history.');
      setForm({ title: '', company: '', location: '', linkedinUrl: '', description: '' });
      openJob(result.job);
    });
  };
  const likelyRoles = ['Software Engineer', 'Data Analyst', 'Product Intern', 'Graduate Trainee'];
  return <><div className="page-heading"><div><div className="eyebrow">LINKEDIN JOB SEARCH</div><h1>Find your next opportunity</h1><p className="muted">Add a LinkedIn job link or paste its description. We never scrape LinkedIn.</p></div></div>
    <div className="search-layout"><form className="panel search-form" onSubmit={submit}><div className="form-heading"><span className="section-icon">⌕</span><div><h3>Analyze a job</h3><p>Bring a role you found on LinkedIn</p></div></div>
      <div className="form-grid"><label>Job title<input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Junior Software Engineer" /></label><label>Company<input value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} placeholder="Company name" /></label><label>Location<input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} placeholder="e.g. Bengaluru / Remote" /></label><label>Original LinkedIn job URL <span className="optional">optional</span><input type="url" value={form.linkedinUrl} onChange={(e) => setForm({ ...form, linkedinUrl: e.target.value })} placeholder="https://www.linkedin.com/jobs/view/..." /></label></div>
      <label>Job description<textarea required minLength="50" rows="8" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Paste the full job description here so we can check skills, education and experience requirements." /></label>
      <div className="form-bottom"><span>🔒 Job details stay in your private account</span><button className="button primary" disabled={busy}>{busy ? 'Analyzing…' : 'Analyze job'} <span>→</span></button></div>
      <div className="suggestion-line"><span>Popular fresher roles:</span>{likelyRoles.map((role) => <button type="button" key={role} onClick={() => setForm({ ...form, title: role })}>{role}</button>)}</div>
    </form><aside className="search-aside"><div className="panel aside-note"><div className="note-symbol">✦</div><h3>Built for freshers</h3><p>We look for graduate, entry-level and internship signals, and flag experience or eligibility requirements that need a closer look.</p><div className="note-divider" /><strong>How matching works</strong><ul><li>Skills overlap</li><li>Education fit</li><li>Graduation-year eligibility</li><li>Experience requirements</li></ul></div>
      <div className="panel search-history"><div className="history-title"><strong>Search history</strong><span>{jobs.length} jobs</span></div>{jobs.slice(0, 4).map((job) => <button key={job._id} onClick={() => openJob(job)}><span>{job.title}</span><small>{job.match?.score || 0}%</small></button>)}{jobs.length === 0 && <p className="muted mini-empty">Your analyzed jobs will show up here.</p>}</div>
    </aside></div>
  </>;
}

function Tracker({ jobs, refresh, run, openJob }) {
  const [filter, setFilter] = useState('All jobs');
  const [query, setQuery] = useState('');
  const [minimumMatch, setMinimumMatch] = useState('Any match');
  const [experienceFilter, setExperienceFilter] = useState('Any experience');
  const filtered = jobs.filter((job) => {
    const searchable = [job.title, job.company, job.location, job.description, job.match?.requiredSkills?.join(' '), job.match?.salaryDisclosure].join(' ').toLowerCase();
    const matchesStatus = filter === 'All jobs' || job.status === filter;
    const matchesQuery = !query.trim() || searchable.includes(query.trim().toLowerCase());
    const matchesScore = minimumMatch === 'Any match' || (job.match?.score || 0) >= Number(minimumMatch);
    const experience = job.match?.experienceRequired || 'Unclear';
    const matchesExperience = experienceFilter === 'Any experience' ||
      (experienceFilter === 'Fresher-friendly' && job.match?.experienceCompatible !== false && experience !== 'Unclear') ||
      (experienceFilter === 'Needs review' && (job.match?.experienceCompatible === false || job.match?.unclearRequirements));
    return matchesStatus && matchesQuery && matchesScore && matchesExperience;
  });
  return <><div className="page-heading"><div><div className="eyebrow">YOUR APPLICATION PIPELINE</div><h1>Application tracker</h1><p className="muted">Keep every opportunity organized, from first look to final outcome.</p></div></div>
    <div className="tracker-toolbar"><span>{filtered.length} opportunities</span><div className="tracker-filters"><input aria-label="Search jobs by title, location, skills or salary" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search title, location, skills or salary" /><select value={filter} onChange={(e) => setFilter(e.target.value)}><option>All jobs</option>{statusOptions.map((status) => <option key={status}>{status}</option>)}</select><select aria-label="Minimum match score" value={minimumMatch} onChange={(e) => setMinimumMatch(e.target.value)}><option>Any match</option><option value="50">50%+ match</option><option value="80">80%+ match</option></select><select aria-label="Experience requirements" value={experienceFilter} onChange={(e) => setExperienceFilter(e.target.value)}><option>Any experience</option><option>Fresher-friendly</option><option>Needs review</option></select></div></div>
    <div className="tracker-list">{filtered.map((job) => <article className="tracker-card" key={job._id}><button className="tracker-main" onClick={() => openJob(job)}><div className="company-monogram">{job.company?.slice(0, 1).toUpperCase() || 'J'}</div><div className="tracker-info"><strong>{job.title}</strong><span>{job.company} · {job.location}</span><small>Added {new Date(job.createdAt).toLocaleDateString()}</small></div><div className="tracker-match"><strong>{job.match?.score || 0}%</strong><small>match</small></div></button><div className="tracker-end"><span className={`status-tag ${statusClass(job.status)}`}>{job.status}</span><select aria-label={`Update status for ${job.title}`} value={job.status} onChange={(e) => run(async () => { await api(`/jobs/${job._id}/status`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: e.target.value, submissionConfirmed: e.target.value === 'Application Submitted' }) }); await refresh(); }, 'Application status updated.')}><option value={job.status}>{job.status}</option>{statusOptions.filter((item) => item !== job.status && item !== 'Application Submitted').map((item) => <option key={item}>{item}</option>)}</select></div></article>)}
      {filtered.length === 0 && <div className="panel"><EmptyState title="Nothing to track here yet" detail="Add jobs from LinkedIn to create your application pipeline." /></div>}</div>
    <div className="tracker-footnote">To mark an application as submitted, open its details and confirm that you submitted it manually.</div>
  </>;
}

function Profile({ profile, updateProfile, busy, run, reload, resumeUrl }) {
  const uploadResume = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const data = new FormData(); data.append('resume', file);
    run(async () => { await api('/profile/resume', { method: 'POST', body: data }); await reload(); }, 'Resume uploaded and parsed.');
    event.target.value = '';
  };
  return <><div className="page-heading"><div><div className="eyebrow">YOUR CANDIDATE PROFILE</div><h1>Tell us about yourself</h1><p className="muted">We use these details for matching and truthful application drafts.</p></div></div>
    <form className="panel profile-form" onSubmit={(e) => { e.preventDefault(); run(async () => { await api('/profile', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(profile) }); await reload(); }, 'Profile saved.'); }}>
      <div className="profile-section"><div className="section-heading"><span className="section-icon">◉</span><div><h3>Personal details</h3><p>Your contact and education information</p></div></div><div className="form-grid">{fields.slice(0, 8).map(([key, label]) => <label key={key}>{label}<input value={profile[key] || ''} onChange={(e) => updateProfile(key, e.target.value)} required={['fullName', 'email'].includes(key)} /></label>)}</div></div>
      <div className="profile-section"><div className="section-heading"><span className="section-icon">⌘</span><div><h3>Skills and experience</h3><p>Share only skills and projects you can speak to</p></div></div><div className="form-grid">{fields.slice(8).map(([key, label]) => <label className={['projects', 'technicalSkills'].includes(key) ? 'span-two' : ''} key={key}>{label}{key === 'projects' || key === 'technicalSkills' || key === 'programmingLanguages' ? <textarea rows="3" value={profile[key] || ''} onChange={(e) => updateProfile(key, e.target.value)} placeholder="Separate items with commas" /> : <input value={profile[key] || ''} onChange={(e) => updateProfile(key, e.target.value)} />}</label>)}</div></div>
      <div className="profile-section resume-section"><div className="section-heading"><span className="section-icon">▧</span><div><h3>Resume</h3><p>PDF only, up to 5 MB. Parsed text supports local skill matching and can ground drafts.</p></div></div><div className="resume-upload"><div className="resume-file"><span className="pdf-icon">PDF</span><div><strong>{profile.resumeName || 'No resume uploaded'}</strong><small>{profile.resumeName ? 'Securely stored in your account' : 'Upload a text-based PDF'}</small></div>{resumeUrl && <a href={resumeUrl} target="_blank" rel="noreferrer" className="text-button">Preview</a>}</div><label className="button secondary upload-button">Upload PDF<input type="file" accept="application/pdf,.pdf" onChange={uploadResume} /></label></div></div>
      <div className="profile-footer"><span>Experience level: <strong>Fresher</strong></span><button className="button primary" disabled={busy}>Save profile <span>→</span></button></div>
    </form>
  </>;
}

function Settings() {
  return <><div className="page-heading"><div><div className="eyebrow">PREFERENCES & PRIVACY</div><h1>Settings</h1><p className="muted">Understand how your information and applications are handled.</p></div></div><div className="settings-grid"><section className="panel settings-card"><span className="section-icon">🔒</span><h3>Your privacy</h3><p>Your resume and profile are private to your account. Passwords are hashed; session cookies are HTTP-only.</p><div className="setting-row"><span>LinkedIn passwords or cookies</span><strong>Never requested</strong></div><div className="setting-row"><span>Automatic scraping or applying</span><strong>Not used</strong></div><div className="setting-row"><span>Supported job source</span><strong>LinkedIn only</strong></div></section><section className="panel settings-card"><span className="section-icon">✓</span><h3>You stay in control</h3><p>NextStep prepares research and drafts. You always review the original job page and submit manually.</p><div className="manual-flow"><span>Review job</span><b>→</b><span>Open LinkedIn</span><b>→</b><span>You submit</span></div></section></div><div className="settings-callout">AI-generated content can be inaccurate. Before each preparation, you choose whether to send your name, education, skills, projects, extracted resume text and job description to the configured OpenAI API. Verify every draft before using it.</div></>;
}

function JobModal({ job, close, refresh, run, busy, resumeUrl, error, notice }) {
  const [current, setCurrent] = useState(job);
  const [confirming, setConfirming] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [aiConsent, setAiConsent] = useState(false);
  useEffect(() => { setCurrent(job); }, [job]);
  const score = current.match?.score || 0;
  const relevant = score >= 50 && current.match?.experienceCompatible !== false &&
    current.match?.educationEligible !== false && current.match?.graduationYearEligible !== false;
  const changeStatus = async (status, submissionConfirmed = false) => {
    const result = await api(`/jobs/${current._id}/status`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status, submissionConfirmed }) });
    setCurrent(result.job); await refresh();
  };
  const prepare = () => setAiConsent(true);
  const generateMaterials = () => run(async () => {
    const result = await api(`/jobs/${current._id}/prepare`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ aiDataConsent: true })
    });
    setCurrent(result.job); await refresh();
  }, 'Application materials are ready to review.');
  const confirmOpen = () => {
    window.open(current.linkedinUrl, '_blank', 'noopener,noreferrer');
    setConfirming(false);
    run(async () => changeStatus('Waiting for Confirmation'));
  };
  const markSubmitted = () => run(async () => {
    await changeStatus('Application Submitted', true);
    setSubmitted(false);
  }, 'Marked submitted based on your confirmation.');
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) close(); }}><div className="job-modal">
    <div className="modal-top"><div className="modal-company"><div className="company-monogram large">{current.company?.slice(0, 1).toUpperCase() || 'J'}</div><div><div className="eyebrow">JOB DETAILS</div><h2>{current.title}</h2><p>{current.company} · {current.location}</p></div></div><button className="close-button" onClick={close}>×</button></div>
    <div className="modal-content">{error && <div className="alert error-alert modal-alert">{error}</div>}{notice && <div className="alert success-alert modal-alert">{notice}</div>}<div className="match-banner"><div className="score-ring">{score}<small>%</small></div><div><strong>{relevant ? 'Promising profile match' : 'Review requirements carefully'}</strong><p>{current.match?.experienceRequired || 'Experience unclear'} · {current.match?.educationEligible === false ? 'Education may not align' : 'Education reviewed'}</p></div><span className={`status-tag ${statusClass(current.status)}`}>{current.status}</span></div>
      <section className="modal-section"><h3>Why this match?</h3><ul className="reason-list">{(current.match?.reasons || []).map((reason, i) => <li key={i}>{reason}</li>)}</ul>{current.match?.missingSkills?.length > 0 && <p className="missing-skills"><strong>Job skills not listed in your profile:</strong> {current.match.missingSkills.join(', ')}</p>}{current.match?.unclearRequirements && <div className="warning-note">Some requirements are unclear or may not match your profile. Verify eligibility on the original listing before applying.</div>}{current.match?.graduationYearEligible === false && <div className="warning-note">The stated graduation-year requirement does not appear to include your graduation year.</div>}</section>
      {profileResume(resumeUrl, 'Resume preview')}
      <section className="modal-section job-description"><h3>Job description</h3><p>{current.description}</p></section>
      {current.preparation && <div className="prepared-materials"><section className="modal-section"><h3>Customized cover letter</h3><pre>{current.preparation.coverLetter}</pre></section><section className="modal-section"><h3>Recruiter message</h3><pre>{current.preparation.recruiterMessage}</pre></section><section className="modal-section"><h3>Application answers</h3>{(current.preparation.applicationAnswers || []).map((item, i) => <p key={i}><strong>{item.question}</strong><br />{item.answer}</p>)}</section><section className="modal-section"><h3>Resume suggestions</h3><ul>{(current.preparation.resumeImprovements || []).map((item, i) => <li key={i}>{item}</li>)}</ul></section></div>}
    </div>
    <div className="modal-footer">{current.linkedinUrl ? <a href={current.linkedinUrl} target="_blank" rel="noreferrer" className="text-button">Original LinkedIn listing ↗</a> : <span className="muted">No LinkedIn URL provided</span>}<div className="modal-actions">
      {current.status === 'Waiting for Confirmation' && <button className="button secondary" onClick={() => setSubmitted(true)}>I submitted manually</button>}
      {!current.preparation && <button className="button secondary" onClick={prepare} disabled={busy}>Prepare application</button>}
      {current.linkedinUrl && <button className="button primary" disabled={!relevant || busy} onClick={() => setConfirming(true)}>Review & open LinkedIn <span>→</span></button>}
    </div></div>
  </div>
    {aiConsent && <div className="confirm-overlay"><div className="confirm-card compact"><button className="close-button" onClick={() => setAiConsent(false)}>×</button><div className="confirm-icon">✦</div><div className="eyebrow">OPTIONAL AI PREPARATION</div><h2>Share details for a draft?</h2><p>To prepare application materials, NextStep sends this job description plus your name, education, listed skills, projects and extracted resume text to the OpenAI API configured by the app owner. Your email, phone and LinkedIn credentials are not sent. OpenAI may process this information under its own privacy terms.</p><div className="confirm-buttons"><button className="button secondary" onClick={() => setAiConsent(false)}>Cancel</button><button className="button primary" onClick={() => { setAiConsent(false); generateMaterials(); }}>I agree — prepare materials</button></div></div></div>}
    {confirming && <div className="confirm-overlay"><div className="confirm-card"><button className="close-button" onClick={() => setConfirming(false)}>×</button><div className="confirm-icon">↗</div><div className="eyebrow">FINAL REVIEW</div><h2>Ready to review this application?</h2><p>NextStep will open the original LinkedIn page in a new tab. You review and submit the application yourself.</p><div className="confirm-summary"><div><span>Company</span><strong>{current.company}</strong></div><div><span>Job title</span><strong>{current.title}</strong></div><div><span>Location</span><strong>{current.location}</strong></div><div><span>Experience required</span><strong>{current.match?.experienceRequired || 'Unclear'}</strong></div><div><span>Job match</span><strong>{score}%</strong></div><div><span>Resume</span><strong>{profileResumeName(resumeUrl) ? 'Preview available' : 'Not uploaded'}</strong></div></div>{resumeUrl ? <iframe title="Resume preview in application confirmation" className="confirm-resume-preview" src={resumeUrl} /> : <div className="confirm-preview"><strong>Resume preview</strong><p>No resume uploaded. Add one in your Profile if the application requires it.</p></div>}<div className="confirm-preview"><strong>Cover letter preview</strong><p>{current.preparation?.coverLetter ? `${current.preparation.coverLetter.slice(0, 220)}${current.preparation.coverLetter.length > 220 ? '…' : ''}` : 'No cover letter prepared yet. You can prepare one from the job details before applying.'}</p></div><a href={current.linkedinUrl} target="_blank" rel="noreferrer" className="url-preview">{current.linkedinUrl}</a><p className="confirm-question">Do you want to proceed with this application?</p><div className="confirm-buttons"><button className="button secondary" onClick={() => run(async () => { await changeStatus('Skipped'); setConfirming(false); }, 'Job skipped.')}>Skip job</button><button className="button secondary" onClick={() => { setConfirming(false); run(async () => changeStatus('Matched'), 'Job saved for later.'); }}>Save for later</button><button className="button primary" onClick={confirmOpen} disabled={busy}>Confirm and open application <span>→</span></button></div><div className="manual-note">This does not submit your application. You will finish it manually on LinkedIn.</div></div></div>}
    {submitted && <div className="confirm-overlay"><div className="confirm-card compact"><button className="close-button" onClick={() => setSubmitted(false)}>×</button><div className="confirm-icon green">✓</div><h2>Did you submit this application?</h2><p>Only confirm if you completed and submitted it yourself on LinkedIn.</p><div className="confirm-buttons"><button className="button secondary" onClick={() => setSubmitted(false)}>Not yet</button><button className="button primary" onClick={markSubmitted}>Yes, I submitted it</button></div></div></div>}
  </div>;
}

function profileResume(url, title) {
  if (!url) return <section className="modal-section"><h3>{title}</h3><p className="muted">Upload a PDF resume in your Profile to preview it here.</p></section>;
  return <section className="modal-section"><h3>{title}</h3><iframe title={title} className="resume-preview" src={url} /></section>;
}
function profileResumeName(url) { return Boolean(url); }
function statusClass(status = '') { return status.toLowerCase().replace(/\s+/g, '-'); }
function EmptyState({ title, detail, action, onClick }) { return <div className="empty-state"><div className="empty-symbol">⌕</div><strong>{title}</strong><p>{detail}</p>{action && <button className="text-button" onClick={onClick}>{action} →</button>}</div>; }

createRoot(document.getElementById('root')).render(<React.StrictMode><App /></React.StrictMode>);
