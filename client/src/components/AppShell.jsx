import React, { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import {
  LayoutDashboard,
  Search,
  Target,
  Briefcase,
  FileText,
  MessageSquareCode,
  Map,
  BarChart3,
  Bell,
  UserCog,
  ShieldCheck,
  LogOut,
  Menu,
  X
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

const CANDIDATE_NAV = [
  { to: '/overview', label: 'Overview', icon: LayoutDashboard },
  { to: '/discover', label: 'Discover Jobs', icon: Search },
  { to: '/matches', label: 'Job Matches', icon: Target },
  { to: '/applications', label: 'My Applications', icon: Briefcase },
  { to: '/resumes', label: 'Resume Studio', icon: FileText },
  { to: '/interview', label: 'AI Interview', icon: MessageSquareCode },
  { to: '/roadmap', label: 'Learning Roadmap', icon: Map },
  { to: '/analytics', label: 'Career Analytics', icon: BarChart3 },
  { to: '/notifications', label: 'Notifications', icon: Bell, badgeKey: 'unread' },
  { to: '/profile', label: 'Profile & Settings', icon: UserCog }
];

export function AppShell() {
  const { user, logout, unreadNotifications } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const displayName = user?.profile?.fullName || 'Candidate';
  const initial = (displayName || user?.email || 'N').slice(0, 1).toUpperCase();

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileOpen ? 'open' : ''}`}>
        <div className="brand-row">
          <div className="brand">
            <span className="brand-mark">N</span>
            <span>
              nextstep<span className="brand-dot">.</span>
              <small>AI CAREER ASSISTANT</small>
            </span>
          </div>
          <button className="mobile-close" type="button" onClick={() => setMobileOpen(false)} aria-label="Close navigation">
            <X size={18} />
          </button>
        </div>

        <div className="sidebar-label">CAREER WORKSPACE</div>
        <nav aria-label="Main navigation">
          {CANDIDATE_NAV.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
              >
                <Icon size={16} />
                <span>{item.label}</span>
                {item.badgeKey === 'unread' && unreadNotifications > 0 && (
                  <span className="nav-count">{unreadNotifications}</span>
                )}
              </NavLink>
            );
          })}
        </nav>

        {user?.role === 'admin' && (
          <div className="admin-nav-block">
            <div className="sidebar-label">ADMINISTRATION</div>
            <nav aria-label="Admin navigation">
              <NavLink
                to="/admin"
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
              >
                <ShieldCheck size={16} />
                <span>Admin Console</span>
              </NavLink>
            </nav>
          </div>
        )}

        <div className="sidebar-bottom">
          <div className="help-box">
            <div className="help-icon">✦</div>
            <strong>Human-in-the-loop</strong>
            <p>AI prepares drafts and insights. You review and submit applications manually.</p>
          </div>
          <div className="user-chip">
            <div className="avatar">{initial}</div>
            <div className="user-meta">
              <strong>{displayName}</strong>
              <small>{user?.email}</small>
            </div>
            <button type="button" title="Sign out" onClick={logout} aria-label="Sign out">
              <LogOut size={15} />
            </button>
          </div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button className="mobile-menu-btn" type="button" onClick={() => setMobileOpen(true)} aria-label="Open menu">
              <Menu size={18} />
            </button>
            <span className="crumb">NextStep Workspace</span>
          </div>
          <div className="top-actions">
            <span className="safe-pill"><i /> Manual submit protected</span>
            <div className="avatar small">{initial}</div>
          </div>
        </header>

        <div className="page-content">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
