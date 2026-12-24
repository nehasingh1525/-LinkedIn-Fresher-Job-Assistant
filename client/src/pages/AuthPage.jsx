import React, { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { apiJson } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';

export function AuthPage({ initialMode = 'login' }) {
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [mode, setMode] = useState(initialMode); // login | register | forgot | reset | verify
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    password: '',
    token: searchParams.get('token') || ''
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    try {
      if (mode === 'login') {
        await login(form.email, form.password);
        navigate('/overview');
      } else if (mode === 'register') {
        await register(form.fullName, form.email, form.password);
        navigate('/overview');
      } else if (mode === 'forgot') {
        const res = await apiJson('/auth/forgot-password', 'POST', { email: form.email });
        setMessage(res.devResetToken ? `${res.message} Dev token: ${res.devResetToken}` : res.message);
      } else if (mode === 'reset') {
        await apiJson('/auth/reset-password', 'POST', { token: form.token, password: form.password });
        setMessage('Password updated. You can now sign in.');
        setMode('login');
      } else if (mode === 'verify') {
        await apiJson('/auth/verify-email', 'POST', { token: form.token });
        setMessage('Email verified successfully.');
        setMode('login');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-visual">
        <div className="brand light">
          <span className="brand-mark">N</span>
          <span>nextstep<span className="brand-dot">.</span></span>
        </div>
        <div className="visual-copy">
          <div className="eyebrow">AI CAREER ASSISTANT PLATFORM</div>
          <h1>Make your next<br />move <em>count.</em></h1>
          <p>Discover matching roles, audit eligibility transparently, tailor factual resumes, practice mock interviews, and build skill roadmaps in one place.</p>
          <div className="visual-stats">
            <div><strong>8-factor</strong><span>explainable match</span></div>
            <div><strong>0</strong><span>auto-submits</span></div>
            <div><strong>100%</strong><span>factual resumes</span></div>
          </div>
        </div>
        <div className="visual-footer">ETHICAL CAREER INTELLIGENCE <span>·</span> YOU REVIEW. YOU APPLY.</div>
      </div>

      <div className="auth-form-side">
        <form className="auth-card" onSubmit={handleSubmit}>
          <div className="eyebrow">
            {mode === 'login' && 'WELCOME BACK'}
            {mode === 'register' && 'GET STARTED'}
            {mode === 'forgot' && 'ACCOUNT RECOVERY'}
            {mode === 'reset' && 'SET NEW PASSWORD'}
            {mode === 'verify' && 'EMAIL VERIFICATION'}
          </div>
          <h2>
            {mode === 'login' && 'Sign in to NextStep'}
            {mode === 'register' && 'Create your account'}
            {mode === 'forgot' && 'Reset your password'}
            {mode === 'reset' && 'Choose a new password'}
            {mode === 'verify' && 'Verify your email'}
          </h2>

          {mode === 'register' && (
            <label>
              Full name
              <input required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} placeholder="e.g. Aanya Sharma" />
            </label>
          )}

          {['login', 'register', 'forgot'].includes(mode) && (
            <label>
              Email address
              <input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="you@example.com" />
            </label>
          )}

          {['reset', 'verify'].includes(mode) && (
            <label>
              Verification / Reset token
              <input required value={form.token} onChange={(e) => setForm({ ...form, token: e.target.value })} placeholder="Paste token" />
            </label>
          )}

          {['login', 'register', 'reset'].includes(mode) && (
            <label>
              Password
              <input required type="password" minLength={mode === 'login' ? 1 : 10} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="At least 10 characters" />
            </label>
          )}

          {error && <div className="form-error">{error}</div>}
          {message && <div className="alert success-alert">{message}</div>}

          <button className="button primary full" type="submit" disabled={busy}>
            {busy ? 'Please wait…' : 'Continue →'}
          </button>

          <div className="auth-links-row">
            {mode === 'login' && (
              <>
                <button type="button" className="text-button" onClick={() => setMode('forgot')}>Forgot password?</button>
                <button type="button" className="text-button" onClick={() => setMode('register')}>Create account</button>
              </>
            )}
            {mode !== 'login' && (
              <button type="button" className="text-button" onClick={() => setMode('login')}>Back to sign in</button>
            )}
            {mode === 'forgot' && (
              <button type="button" className="text-button" onClick={() => setMode('reset')}>Have a reset token?</button>
            )}
          </div>

          <div className="privacy-note">🔒 Private account. We never ask for LinkedIn credentials or cookies.</div>
        </form>
      </div>
    </div>
  );
}
