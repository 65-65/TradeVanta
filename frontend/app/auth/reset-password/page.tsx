'use client';

import { useEffect, useState } from 'react';

export default function ResetPasswordPage() {
  const [token, setToken] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [message, setMessage] = useState('Opening your secure password-reset link...');
  const [ready, setReady] = useState(false);
  const [success, setSuccess] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const receivedToken = params.get('token') || '';
    window.history.replaceState({}, '', '/auth/reset-password');

    if (!receivedToken) {
      setMessage('The reset link is missing its token. Please request a new password-reset email.');
      return;
    }

    setToken(receivedToken);
    setReady(true);
    setMessage('Choose a new password for your TradeVanta account.');
  }, []);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (password.length < 12) {
      setMessage('Your password must contain at least 12 characters.');
      return;
    }
    if (password !== confirm) {
      setMessage('The passwords do not match.');
      return;
    }

    const host = window.location.hostname.replace(/-3000\.app\.github\.dev$/, '-4000.app.github.dev');
    const apiBase = (
      sessionStorage.getItem('tv_api_base') ||
      process.env.NEXT_PUBLIC_API_BASE_URL ||
      (host !== window.location.hostname ? `${window.location.protocol}//${host}/api/v1` : '')
    ).replace(/\/+$/, '');

    if (!apiBase) {
      setMessage('The API address is unavailable. Open TradeVanta and configure the backend connection before trying again.');
      return;
    }

    setBusy(true);
    try {
      const response = await fetch(`${apiBase}/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ token, password }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || 'Password reset failed.');
      setSuccess(true);
      setToken('');
      setPassword('');
      setConfirm('');
      setMessage(data.message || 'Your password has been updated. You can now sign in.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to reset your password. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main style={{
      minHeight: '100vh', display: 'grid', placeItems: 'center', padding: '24px',
      background: '#0b1020', color: '#f5f7ff', fontFamily: 'Arial, sans-serif',
    }}>
      <section style={{
        width: '100%', maxWidth: '480px', padding: '32px',
        border: '1px solid #26334d', borderRadius: '14px',
        background: '#111a2e',
      }}>
        <h1 style={{ marginTop: 0, textAlign: 'center' }}>TradeVanta Password Reset</h1>
        <p role="status" aria-live="polite">{message}</p>
        {ready && !success && (
          <form onSubmit={submit}>
            <label htmlFor="new-password">New password</label>
            <input id="new-password" type="password" autoComplete="new-password"
              minLength={12} required value={password}
              onChange={event => setPassword(event.target.value)}
              style={{ display: 'block', width: '100%', boxSizing: 'border-box', margin: '8px 0 18px', padding: '12px' }} />
            <label htmlFor="confirm-password">Confirm new password</label>
            <input id="confirm-password" type="password" autoComplete="new-password"
              minLength={12} required value={confirm}
              onChange={event => setConfirm(event.target.value)}
              style={{ display: 'block', width: '100%', boxSizing: 'border-box', margin: '8px 0 18px', padding: '12px' }} />
            <button type="submit" disabled={busy}
              style={{ width: '100%', padding: '12px', cursor: 'pointer' }}>
              {busy ? 'Updating password...' : 'Update password'}
            </button>
          </form>
        )}
        {success && <p style={{ textAlign: 'center' }}>
          <a href="/" style={{ color: '#8bb8ff' }}>Return to TradeVanta and sign in</a>
        </p>}
        {!ready && !success && <p style={{ textAlign: 'center' }}>
          <a href="/" style={{ color: '#8bb8ff' }}>Return to TradeVanta</a>
        </p>}
      </section>
    </main>
  );
}
