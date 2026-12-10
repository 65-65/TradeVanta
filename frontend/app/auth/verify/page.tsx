'use client';

import { useEffect, useRef, useState } from 'react';

export default function VerifyEmailPage() {
  const started = useRef(false);
  const [message, setMessage] = useState('Verifying your email address...');
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    const params = new URLSearchParams(window.location.search);
    const token = params.get('token');

    // Remove the sensitive token from the address bar immediately.
    window.history.replaceState({}, '', '/auth/verify');

    if (!token) {
      setMessage('The verification link is missing its token. Please request a new verification email.');
      return;
    }

    const codespacesBackendHost = window.location.hostname.replace(
      /-3000\.app\.github\.dev$/,
      '-4000.app.github.dev'
    );

    const apiBase = (
      sessionStorage.getItem('tv_api_base') ||
      process.env.NEXT_PUBLIC_API_BASE_URL ||
      (codespacesBackendHost !== window.location.hostname
        ? `${window.location.protocol}//${codespacesBackendHost}/api/v1`
        : '')
    ).replace(/\/+$/, '');

    if (!apiBase) {
      setMessage('The API address is not configured in this browser. Open TradeVanta, configure the backend API address in Billing & Payments, then reopen your verification link.');
      return;
    }

    fetch(`${apiBase}/auth/verify-email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ token }),
    })
      .then(async response => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(data.message || 'Email verification failed.');
        }
        setSuccess(true);
        setMessage(data.message || 'Email verified. You can now sign in.');
      })
      .catch(error => {
        setMessage(error.message || 'Unable to verify your email. Please try again.');
      });
  }, []);

  return (
    <main style={{
      minHeight: '100vh',
      display: 'grid',
      placeItems: 'center',
      padding: '24px',
      background: '#0b1020',
      color: '#f5f7ff',
      fontFamily: 'Arial, sans-serif',
    }}>
      <section style={{
        width: '100%',
        maxWidth: '480px',
        padding: '32px',
        border: '1px solid #26334d',
        borderRadius: '14px',
        background: '#111a2e',
        textAlign: 'center',
      }}>
        <h1 style={{ marginTop: 0 }}>TradeVanta Email Verification</h1>
        <p role="status" aria-live="polite">{message}</p>
        {success && (
          <a href="/" style={{ color: '#8bb8ff' }}>
            Continue to TradeVanta and sign in
          </a>
        )}
      </section>
    </main>
  );
}
