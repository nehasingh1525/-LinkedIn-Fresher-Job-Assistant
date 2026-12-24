import React from 'react';

export function BarChart({ data = [], labelKey = 'label', valueKey = 'value', color = '#6657e8', emptyText = 'No recorded data yet.' }) {
  if (!data.length) return <p className="muted chart-empty">{emptyText}</p>;
  const max = Math.max(1, ...data.map((d) => Number(d[valueKey] || 0)));

  return (
    <div className="bar-chart">
      {data.map((item, idx) => {
        const val = Number(item[valueKey] || 0);
        const pct = Math.round((val / max) * 100);
        return (
          <div className="bar-row" key={`${item[labelKey]}-${idx}`}>
            <span className="bar-label" title={item[labelKey]}>{item[labelKey]}</span>
            <div className="bar-track">
              <div className="bar-fill" style={{ width: `${pct}%`, background: color }} />
            </div>
            <strong className="bar-value">{val}</strong>
          </div>
        );
      })}
    </div>
  );
}

export function TrendLineChart({ data = [], xKey = 'period', yKey = 'prepared', secondaryKey = null, emptyText = 'No trend records in this period.' }) {
  if (!data.length) return <p className="muted chart-empty">{emptyText}</p>;
  const width = 460;
  const height = 160;
  const pad = 24;
  const values = data.flatMap((d) => [Number(d[yKey] || 0), ...(secondaryKey ? [Number(d[secondaryKey] || 0)] : [])]);
  const maxY = Math.max(1, ...values);

  const toPoints = (key) =>
    data
      .map((d, i) => {
        const x = data.length === 1 ? width / 2 : pad + (i / (data.length - 1)) * (width - pad * 2);
        const y = height - pad - (Number(d[key] || 0) / maxY) * (height - pad * 2);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');

  return (
    <div className="svg-chart-wrap">
      <svg viewBox={`0 0 ${width} ${height}`} className="trend-svg" role="img" aria-label="Trend chart">
        <line x1={pad} y1={height - pad} x2={width - pad} y2={height - pad} stroke="#e7e9f2" />
        <polyline fill="none" stroke="#6657e8" strokeWidth="2.5" strokeLinejoin="round" points={toPoints(yKey)} />
        {secondaryKey && (
          <polyline fill="none" stroke="#38a169" strokeWidth="2.5" strokeDasharray="4 3" strokeLinejoin="round" points={toPoints(secondaryKey)} />
        )}
        {data.map((d, i) => {
          const x = data.length === 1 ? width / 2 : pad + (i / (data.length - 1)) * (width - pad * 2);
          const y = height - pad - (Number(d[yKey] || 0) / maxY) * (height - pad * 2);
          return <circle key={i} cx={x} cy={y} r="3.5" fill="#6657e8" />;
        })}
      </svg>
      <div className="trend-labels">
        <span>{data[0][xKey]}</span>
        {data.length > 1 && <span>{data[data.length - 1][xKey]}</span>}
      </div>
    </div>
  );
}
