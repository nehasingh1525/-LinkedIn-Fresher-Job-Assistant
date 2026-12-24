import React, { useEffect, useState } from 'react';
import { api } from '../api/client.js';
import { BarChart, TrendLineChart } from '../components/Charts.jsx';
import { LoadingSkeleton, PageHeader, StatCard } from '../components/UI.jsx';

export function AnalyticsPage() {
  const [days, setDays] = useState(90);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    api(`/analytics/overview?days=${days}`)
      .then((res) => active && setData(res))
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [days]);

  if (loading) return <LoadingSkeleton rows={6} />;

  const kpis = data?.kpis || {};

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="REAL-TIME CAREER ANALYTICS"
        title="Career Analytics"
        subtitle="Every chart reflects verified database activity across your jobs, resumes, applications, interviews, and learning logs."
        actions={
          <select value={days} onChange={(e) => setDays(Number(e.target.value))}>
            <option value={7}>Last 7 days</option>
            <option value={30}>Last 30 days</option>
            <option value={90}>Last 90 days</option>
            <option value={365}>Last 365 days</option>
          </select>
        }
      />

      {error && <div className="alert error-alert">{error}</div>}

      <section className="stat-grid">
        <StatCard label="Jobs discovered" value={kpis.totalJobsDiscovered || 0} caption={`${kpis.relevantJobs || 0} eligible matches`} tone="blue" />
        <StatCard label="Saved / Prepared" value={kpis.savedJobs || 0} caption={`${kpis.applicationsPrepared || 0} applications prepared`} tone="purple" />
        <StatCard label="Submitted" value={kpis.applicationsSubmitted || 0} caption={`${kpis.interviewConversionRate || 0}% interview conversion`} tone="orange" />
        <StatCard label="Offers / Interviews" value={kpis.offersReceived || 0} caption={`${kpis.interviewsScheduled || 0} scheduled · ${kpis.rejections || 0} rejected`} tone="green" />
        <StatCard label="Avg Match / Interview" value={`${kpis.avgJobMatchScore || 0}%`} caption={`Interview avg ${kpis.interviewPerformance || 0}% · ${kpis.totalLearningHours || 0}h studied`} tone="purple" />
      </section>

      <div className="two-col-grid">
        <section className="panel">
          <h3>Application Funnel</h3>
          <BarChart data={data?.funnel || []} labelKey="stage" valueKey="count" color="#6657e8" />
        </section>

        <section className="panel">
          <h3>Application Status Distribution</h3>
          <BarChart data={data?.statusDistribution || []} labelKey="status" valueKey="count" color="#46a87c" emptyText="No applications in selected window." />
        </section>
      </div>

      <div className="two-col-grid">
        <section className="panel">
          <h3>Weekly Application Trend</h3>
          <p className="muted">Purple: prepared · Green dashed: submitted</p>
          <TrendLineChart data={data?.weeklyTrend || []} xKey="period" yKey="prepared" secondaryKey="submitted" />
        </section>

        <section className="panel">
          <h3>Interview Score Progression</h3>
          <TrendLineChart data={data?.interviewTrend || []} xKey="date" yKey="score" emptyText="Complete mock interviews to view your score trend." />
        </section>
      </div>

      <div className="two-col-grid">
        <section className="panel">
          <h3>Top Demanded Skills in Your Job Pool</h3>
          <BarChart data={data?.skillDemand || []} labelKey="skill" valueKey="count" color="#5384dd" emptyText="Analyze or sync jobs to compute skill demand." />
        </section>

        <section className="panel">
          <h3>Job Source Distribution & Resume Delta</h3>
          <BarChart data={data?.sourceDistribution || []} labelKey="source" valueKey="count" color="#e39c48" />
          <div className="resume-delta-note">
            Baseline ATS: <strong>{kpis.baselineAtsScore || 0}/100</strong> → Tailored Average: <strong>{kpis.tailoredAtsScore || 0}/100</strong> ({kpis.resumeImprovementScore >= 0 ? `+${kpis.resumeImprovementScore}` : kpis.resumeImprovementScore})
          </div>
        </section>
      </div>
    </div>
  );
}
