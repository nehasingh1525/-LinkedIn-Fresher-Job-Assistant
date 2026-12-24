import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Briefcase, CheckCircle2, Sparkles, Target, TrendingUp } from 'lucide-react';
import { api } from '../api/client.js';
import { EmptyState, LoadingSkeleton, PageHeader, StatCard, StatusBadge } from '../components/UI.jsx';

export function OverviewPage() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [recommendations, setRecommendations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([api('/dashboard'), api('/jobs/recommendations')])
      .then(([dash, recs]) => {
        if (!active) return;
        setData(dash);
        setRecommendations(recs.recommendations || []);
      })
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, []);

  if (loading) return <LoadingSkeleton rows={6} />;

  const stats = data?.stats || {};
  const recentJobs = data?.recentJobs || [];

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="YOUR CAREER COMMAND CENTER"
        title="Overview"
        subtitle="Track discovered roles, match eligibility, tailored applications, and interview readiness."
        actions={
          <div className="btn-row">
            <button className="button secondary" type="button" onClick={() => navigate('/resumes')}>Resume Studio</button>
            <button className="button primary" type="button" onClick={() => navigate('/discover')}>+ Discover / Analyze Job →</button>
          </div>
        }
      />

      {error && <div className="alert error-alert">{error}</div>}

      <section className="stat-grid">
        <StatCard label="Jobs available" value={stats.totalJobs || 0} caption="Discovered & analyzed" icon={<Briefcase size={16} />} tone="blue" />
        <StatCard label="Eligible matches" value={stats.relevantJobs || 0} caption="50%+ & eligible" icon={<Target size={16} />} tone="green" />
        <StatCard label="Applications sent" value={stats.applicationsSubmitted || 0} caption="User-confirmed submissions" icon={<CheckCircle2 size={16} />} tone="orange" />
        <StatCard label="Avg match score" value={`${stats.avgMatchScore || 0}%`} caption="Across evaluated jobs" icon={<TrendingUp size={16} />} tone="purple" />
        <StatCard label="Interview avg" value={`${stats.avgInterviewScore || 0}%`} caption={`${stats.interviews || 0} active interviews`} icon={<Sparkles size={16} />} tone="purple" />
      </section>

      <div className="dash-columns">
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h3>Recommended for your profile</h3>
              <p>Ranked from your skills, preferred roles, location, and fresher eligibility</p>
            </div>
            <button className="text-button" type="button" onClick={() => navigate('/discover')}>Explore all →</button>
          </div>
          {recommendations.length ? (
            <div className="recent-list">
              {recommendations.slice(0, 5).map((job) => (
                <button key={job._id} type="button" className="recent-job" onClick={() => navigate(`/matches/${job._id}`)}>
                  <div className="company-monogram">{(job.company || 'J').slice(0, 1).toUpperCase()}</div>
                  <div className="recent-info">
                    <strong>{job.title}</strong>
                    <span>{job.company} · {job.location}</span>
                    {job.recommendationReasons?.length > 0 && (
                      <small className="rec-reason">{job.recommendationReasons.slice(0, 2).join(' · ')}</small>
                    )}
                  </div>
                  <div className="match-number">{job.recommendationScore}<small>%</small></div>
                </button>
              ))}
            </div>
          ) : (
            <EmptyState
              title="No recommendations yet"
              detail="Complete your profile skills or sync/add jobs in Discover Jobs to receive personalized recommendations."
              actionLabel="Go to Discover Jobs"
              onAction={() => navigate('/discover')}
            />
          )}
        </section>

        <aside className="panel">
          <div className="panel-heading">
            <div>
              <h3>Recent job activity</h3>
              <p>Latest entries in your workspace</p>
            </div>
            <button className="text-button" type="button" onClick={() => navigate('/applications')}>Pipeline →</button>
          </div>
          {recentJobs.length ? (
            <div className="recent-list">
              {recentJobs.map((job) => (
                <button key={job._id} type="button" className="recent-job" onClick={() => navigate(`/matches/${job._id}`)}>
                  <div className="recent-info">
                    <strong>{job.title}</strong>
                    <span>{job.company} · {job.source || 'manual'}</span>
                  </div>
                  <StatusBadge status={job.status || 'Discovered'} />
                </button>
              ))}
            </div>
          ) : (
            <p className="muted">No recent jobs recorded.</p>
          )}
        </aside>
      </div>
    </div>
  );
}
