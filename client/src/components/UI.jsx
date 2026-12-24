import React from 'react';

export function PageHeader({ eyebrow, title, subtitle, actions }) {
  return (
    <div className="page-heading">
      <div>
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h1>{title}</h1>
        {subtitle && <p className="muted">{subtitle}</p>}
      </div>
      {actions && <div className="heading-actions">{actions}</div>}
    </div>
  );
}

export function StatCard({ label, value, caption, icon, tone = 'purple' }) {
  return (
    <div className="stat-card">
      {icon && <div className={`stat-icon ${tone}`}>{icon}</div>}
      <div className="stat-label">{label}</div>
      <strong className="stat-value">{value}</strong>
      {caption && <div className="stat-caption">{caption}</div>}
    </div>
  );
}

export function EmptyState({ icon = '⌕', title, detail, actionLabel, onAction }) {
  return (
    <div className="empty-state">
      <div className="empty-symbol">{icon}</div>
      <strong>{title}</strong>
      <p>{detail}</p>
      {actionLabel && onAction && (
        <button className="button secondary" type="button" onClick={onAction}>
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function LoadingSkeleton({ rows = 3 }) {
  return (
    <div className="skeleton-stack" aria-busy="true" aria-label="Loading content">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="skeleton-line" style={{ width: `${92 - (i % 3) * 14}%` }} />
      ))}
    </div>
  );
}

export function StatusBadge({ status = '' }) {
  const slug = String(status).toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return <span className={`status-tag status-${slug}`}>{status}</span>;
}

export function EligibilityBadge({ status = '' }) {
  const map = {
    Eligible: 'elig-pass',
    'Potentially Eligible': 'elig-warn',
    'Not Eligible': 'elig-fail',
    'Insufficient Information': 'elig-info'
  };
  return <span className={`eligibility-badge ${map[status] || 'elig-info'}`}>{status || 'Unknown'}</span>;
}

export function ToastStack({ error, notice, onClearError, onClearNotice }) {
  return (
    <div className="toast-container">
      {error && (
        <div className="alert error-alert" role="alert">
          <span>{error}</span>
          <button type="button" onClick={onClearError} aria-label="Dismiss error">×</button>
        </div>
      )}
      {notice && (
        <div className="alert success-alert" role="status">
          <span>{notice}</span>
          <button type="button" onClick={onClearNotice} aria-label="Dismiss notification">×</button>
        </div>
      )}
    </div>
  );
}

export function ConsentDialog({ open, title = 'Explicit AI Sharing Consent', description, onCancel, onConfirm, busy }) {
  if (!open) return null;
  return (
    <div className="confirm-overlay" role="dialog" aria-modal="true">
      <div className="confirm-card compact">
        <button className="close-button" type="button" onClick={onCancel}>×</button>
        <div className="confirm-icon">✦</div>
        <div className="eyebrow">PRIVACY & AI CONSENT</div>
        <h2>{title}</h2>
        <p>{description}</p>
        <div className="confirm-buttons">
          <button className="button secondary" type="button" onClick={onCancel} disabled={busy}>Cancel</button>
          <button className="button primary" type="button" onClick={onConfirm} disabled={busy}>
            {busy ? 'Processing…' : 'I agree — continue'}
          </button>
        </div>
      </div>
    </div>
  );
}
