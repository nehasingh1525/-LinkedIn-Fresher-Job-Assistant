import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { AppShell } from './components/AppShell.jsx';
import { LoadingSkeleton } from './components/UI.jsx';
import { AuthPage } from './pages/AuthPage.jsx';
import { OverviewPage } from './pages/OverviewPage.jsx';
import { DiscoverJobsPage } from './pages/DiscoverJobsPage.jsx';
import { JobMatchPage } from './pages/JobMatchPage.jsx';
import { ApplicationsPage } from './pages/ApplicationsPage.jsx';
import { ResumeStudioPage } from './pages/ResumeStudioPage.jsx';
import { InterviewPage } from './pages/InterviewPage.jsx';
import { RoadmapPage } from './pages/RoadmapPage.jsx';
import { AnalyticsPage } from './pages/AnalyticsPage.jsx';
import { NotificationsPage } from './pages/NotificationsPage.jsx';
import { ProfileSettingsPage } from './pages/ProfileSettingsPage.jsx';
import { AdminPage } from './pages/AdminPage.jsx';

function ProtectedRoute({ children, adminOnly = false }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="page-content">
        <LoadingSkeleton rows={5} />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (adminOnly && user.role !== 'admin') return <Navigate to="/overview" replace />;
  return children;
}

export function AppRoutes() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="page-content">
        <LoadingSkeleton rows={6} />
      </div>
    );
  }

  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/overview" replace /> : <AuthPage initialMode="login" />} />
      <Route path="/register" element={user ? <Navigate to="/overview" replace /> : <AuthPage initialMode="register" />} />
      <Route path="/forgot-password" element={<AuthPage initialMode="forgot" />} />
      <Route path="/reset-password" element={<AuthPage initialMode="reset" />} />
      <Route path="/verify-email" element={<AuthPage initialMode="verify" />} />

      <Route path="/" element={<ProtectedRoute><AppShell /></ProtectedRoute>}>
        <Route index element={<Navigate to="/overview" replace />} />
        <Route path="overview" element={<OverviewPage />} />
        <Route path="discover" element={<DiscoverJobsPage />} />
        <Route path="matches" element={<JobMatchPage />} />
        <Route path="matches/:jobId" element={<JobMatchPage />} />
        <Route path="applications" element={<ApplicationsPage />} />
        <Route path="resumes" element={<ResumeStudioPage />} />
        <Route path="interview" element={<InterviewPage />} />
        <Route path="roadmap" element={<RoadmapPage />} />
        <Route path="analytics" element={<AnalyticsPage />} />
        <Route path="notifications" element={<NotificationsPage />} />
        <Route path="profile" element={<ProfileSettingsPage />} />
        <Route path="settings" element={<ProfileSettingsPage />} />
        <Route path="admin" element={<ProtectedRoute adminOnly><AdminPage /></ProtectedRoute>} />
      </Route>

      <Route path="*" element={<Navigate to={user ? '/overview' : '/login'} replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}
