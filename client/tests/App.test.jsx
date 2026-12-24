import React from 'react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App, { AppRoutes } from '../src/App.jsx';
import { AuthProvider } from '../src/context/AuthContext.jsx';
import { BarChart } from '../src/components/Charts.jsx';
import { EligibilityBadge } from '../src/components/UI.jsx';

describe('NextStep Frontend Tests', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders login screen when unauthenticated and switches to registration', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ error: 'Please sign in' }), {
        status: 401,
        headers: { 'content-type': 'application/json' }
      })
    );

    render(<App />);
    await waitFor(() => {
      expect(screen.getByText(/Sign in to NextStep/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Create account/i }));
    expect(screen.getByText(/Create your account/i)).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/Aanya Sharma/i)).toBeInTheDocument();
  });

  it('renders authenticated workspace navigation and hides Admin link for candidates', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((url) => {
      if (String(url).includes('/api/auth/me')) {
        return Promise.resolve(new Response(JSON.stringify({
          user: { id: '1', email: 'cand@test.com', role: 'candidate', profile: { fullName: 'Aanya' } }
        }), { status: 200, headers: { 'content-type': 'application/json' } }));
      }
      if (String(url).includes('/api/notifications')) {
        return Promise.resolve(new Response(JSON.stringify({ notifications: [], unreadCount: 2, reminders: [] }), {
          status: 200,
          headers: { 'content-type': 'application/json' }
        }));
      }
      if (String(url).includes('/api/dashboard')) {
        return Promise.resolve(new Response(JSON.stringify({ stats: { totalJobs: 3, relevantJobs: 2 }, recentJobs: [] }), {
          status: 200,
          headers: { 'content-type': 'application/json' }
        }));
      }
      return Promise.resolve(new Response(JSON.stringify({ recommendations: [] }), {
        status: 200,
        headers: { 'content-type': 'application/json' }
      }));
    });

    render(
      <MemoryRouter initialEntries={['/overview']}>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Overview' })).toBeInTheDocument();
    });

    const mainNav = within(screen.getByRole('navigation', { name: 'Main navigation' }));
    expect(mainNav.getByText('Discover Jobs')).toBeInTheDocument();
    expect(mainNav.getByText('Resume Studio')).toBeInTheDocument();
    expect(mainNav.getByText('AI Interview')).toBeInTheDocument();
    expect(mainNav.getByText('Learning Roadmap')).toBeInTheDocument();
    expect(mainNav.getByText('Career Analytics')).toBeInTheDocument();
    expect(screen.queryByText('Admin Console')).not.toBeInTheDocument();
  });

  it('renders BarChart empty state and EligibilityBadge variants accurately', () => {
    render(
      <div>
        <BarChart data={[]} emptyText="No records found" />
        <EligibilityBadge status="Not Eligible" />
      </div>
    );
    expect(screen.getByText('No records found')).toBeInTheDocument();
    expect(screen.getByText('Not Eligible')).toBeInTheDocument();
  });
});
