'use client';

import { useEffect, useState } from 'react';

type Stage = 'password' | 'verify' | 'company' | 'company-verify';

export default function AcceptStaffInvitationPage() {
  const [token, setToken] = useState('');
  const [personalEmail, setPersonalEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [code, setCode] = useState('');
  const [challengeId, setChallengeId] = useState('');
  const [maskedEmail, setMaskedEmail] = useState('');
  const [continuationToken, setContinuationToken] = useState('');
  const [companyChallengeId, setCompanyChallengeId] = useState('');
  const [companyMaskedEmail, setCompanyMaskedEmail] = useState('');
  const [stage, setStage] = useState<Stage>('password');
  const [message, setMessage] = useState('Opening your secure staff invitation...');
  const [ready, setReady] = useState(false);
  const [success, setSuccess] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const receivedToken = params.get('token') || '';
    window.history.replaceState({}, '', '/admin-portal/accept-invitation');

    if (!receivedToken) {
      setMessage('The invitation link is missing its token. Ask your administrator to send a new invitation.');
      return;
    }

    setToken(receivedToken);
    setReady(true);
    setMessage('Create a secure password and provide a personal email address for staff verification.');
  }, []);

  function getApiBase() {
    const host = window.location.hostname.replace(
      /-3000\.app\.github\.dev$/,
      '-4000.app.github.dev',
    );

    return (
      sessionStorage.getItem('tv_api_base') ||
      process.env.NEXT_PUBLIC_API_BASE_URL ||
      (host !== window.location.hostname
        ? `${window.location.protocol}//${host}/api/v1`
        : '')
    ).replace(/\/+$/, '');
  }

  async function readResponse(response: Response) {
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const detail = data.message;
      const messageText = Array.isArray(detail)
        ? detail.join(' ')
        : typeof detail === 'string'
          ? detail
          : detail?.message || 'The request could not be completed.';
      const error = new Error(messageText) as Error & { payload?: any };
      error.payload = detail;
      throw error;
    }
    return data;
  }

  async function submitPassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (password.length < 12) {
      setMessage('Your password must contain at least 12 characters.');
      return;
    }
    if (password !== confirm) {
      setMessage('The passwords do not match.');
      return;
    }
    if (!personalEmail.trim()) {
      setMessage('Enter a personal email address for staff verification.');
      return;
    }

    const apiBase = getApiBase();
    if (!apiBase) {
      setMessage('The backend address is unavailable. Please contact your TradeVanta administrator.');
      return;
    }

    setBusy(true);
    try {
      const response = await fetch(`${apiBase}/auth/staff-invitations/accept`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ token, password, personalEmail: personalEmail.trim() }),
      });
      const data = await readResponse(response);

      setChallengeId(data.challengeId || '');
      setMaskedEmail(data.maskedEmail || personalEmail.trim());
      setStage('verify');
      setToken('');
      setPassword('');
      setConfirm('');
      setMessage(data.message || 'A six-digit verification code has been sent to your personal email address.');
    } catch (error) {
      const payload = (error as Error & { payload?: any }).payload;
      if (payload?.challengeId) {
        setChallengeId(payload.challengeId);
        setMaskedEmail(payload.maskedEmail || personalEmail.trim());
        setStage('verify');
        setToken('');
        setPassword('');
        setConfirm('');
        setMessage(payload.message || 'The verification email could not be delivered. Use resend to try again.');
      } else {
        setMessage(error instanceof Error ? error.message : 'Unable to accept this invitation. Please contact your administrator.');
      }
    } finally {
      setBusy(false);
    }
  }

  async function submitCode(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!/^\d{6}$/.test(code)) {
      setMessage('Enter the six-digit code sent to your personal email.');
      return;
    }

    const apiBase = getApiBase();
    if (!apiBase || !challengeId) {
      setMessage('The verification session is unavailable. Contact your TradeVanta administrator for a new invitation.');
      return;
    }

    setBusy(true);
    try {
      const response = await fetch(`${apiBase}/auth/staff-invitations/contact-email/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ challengeId, code }),
      });
      const data = await readResponse(response);

      if (!data.continuationToken) {
        throw new Error('Personal email verified, but the secure continuation session was not returned. Contact your administrator.');
      }

      setContinuationToken(data.continuationToken);
      setChallengeId('');
      setCode('');
      setStage('company');
      setMessage('Personal email verified. Preparing your TradeVanta company mailbox...');

      try {
        const companyResponse = await fetch(`${apiBase}/auth/staff-invitations/company-email/start`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ continuationToken: data.continuationToken }),
        });
        const companyData = await readResponse(companyResponse);

        setCompanyChallengeId(companyData.challengeId || '');
        setCompanyMaskedEmail(companyData.maskedEmail || '');
        setStage('company-verify');
        setMessage(companyData.message || 'A verification code has been sent to your TradeVanta company mailbox.');
      } catch (companyError) {
        setStage('company');
        setMessage(companyError instanceof Error
          ? companyError.message
          : 'Company mailbox setup is not currently available. Your staff account remains pending.');
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to verify this code. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function startCompanyVerification() {
    const apiBase = getApiBase();
    if (!apiBase || !continuationToken) {
      setMessage('The secure verification session is unavailable. Contact your TradeVanta administrator.');
      return;
    }

    setBusy(true);
    try {
      const response = await fetch(`${apiBase}/auth/staff-invitations/company-email/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ continuationToken }),
      });
      const data = await readResponse(response);

      setCompanyChallengeId(data.challengeId || '');
      setCompanyMaskedEmail(data.maskedEmail || '');
      setCode('');
      setStage('company-verify');
      setMessage(data.message || 'A verification code has been sent to your TradeVanta company mailbox.');
    } catch (error) {
      setStage('company');
      setMessage(error instanceof Error ? error.message : 'Company mailbox setup is not currently available. Your staff account remains pending.');
    } finally {
      setBusy(false);
    }
  }

  async function submitCompanyCode(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!/^\d{6}$/.test(code)) {
      setMessage('Enter the six-digit code sent to your TradeVanta company mailbox.');
      return;
    }

    const apiBase = getApiBase();
    if (!apiBase || !continuationToken || !companyChallengeId) {
      setMessage('The company-email verification session is unavailable. Please retry mailbox setup or contact your administrator.');
      return;
    }

    setBusy(true);
    try {
      const response = await fetch(`${apiBase}/auth/staff-invitations/company-email/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          continuationToken,
          challengeId: companyChallengeId,
          code,
        }),
      });
      const data = await readResponse(response);

      setSuccess(true);
      setReady(false);
      setCode('');
      setContinuationToken('');
      setCompanyChallengeId('');
      setMessage(data.message || 'Your company email is verified and your staff account is active. You can now sign in.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to verify the company-email code. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function resendCompanyCode() {
    const apiBase = getApiBase();
    if (!apiBase || !continuationToken) {
      setMessage('The secure verification session is unavailable. Contact your TradeVanta administrator.');
      return;
    }

    setBusy(true);
    try {
      const response = await fetch(`${apiBase}/auth/staff-invitations/company-email/resend`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ continuationToken }),
      });
      const data = await readResponse(response);

      setCompanyChallengeId(data.challengeId || '');
      setCompanyMaskedEmail(data.maskedEmail || companyMaskedEmail);
      setCode('');
      setStage('company-verify');
      setMessage(data.message || 'A new company-email verification code has been sent.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to resend the company-email verification code.');
    } finally {
      setBusy(false);
    }
  }

  async function resendCode() {
    const apiBase = getApiBase();
    if (!apiBase || !challengeId) {
      setMessage('The verification session is unavailable. Contact your TradeVanta administrator.');
      return;
    }

    setBusy(true);
    try {
      const response = await fetch(`${apiBase}/auth/staff-invitations/contact-email/resend`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ challengeId }),
      });
      const data = await readResponse(response);

      setChallengeId(data.challengeId || challengeId);
      setMaskedEmail(data.maskedEmail || maskedEmail);
      setCode('');
      setMessage(data.message || 'A new six-digit verification code has been sent to your personal email.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to resend the verification code.');
    } finally {
      setBusy(false);
    }
  }

  const inputStyle: React.CSSProperties = {
    display: 'block',
    width: '100%',
    boxSizing: 'border-box',
    margin: '8px 0 18px',
    padding: '12px',
    borderRadius: '6px',
    border: '1px solid #34445f',
    background: '#0b1426',
    color: '#f5f7ff',
  };

  const buttonStyle: React.CSSProperties = {
    width: '100%',
    padding: '13px',
    border: 0,
    borderRadius: '6px',
    background: '#3979e8',
    color: '#ffffff',
    fontWeight: 700,
    cursor: busy ? 'wait' : 'pointer',
    opacity: busy ? 0.7 : 1,
  };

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
      }}>
        <p style={{
          textAlign: 'center',
          color: '#8bb8ff',
          fontSize: '12px',
          letterSpacing: '2px',
          fontWeight: 700,
        }}>
          TRADEVANTA · ADMINISTRATION
        </p>

        <h1 style={{ marginTop: 0, textAlign: 'center' }}>
          {stage === 'password'
            ? 'Accept Staff Invitation'
            : stage === 'verify'
              ? 'Verify Personal Email'
              : stage === 'company'
                ? 'Set Up Company Mailbox'
                : 'Verify Company Email'}
        </h1>

        <p role="status" aria-live="polite">{message}</p>

        {ready && !success && stage === 'password' && (
          <form onSubmit={submitPassword}>
            <label htmlFor="staff-personal-email">Personal email address</label>
            <input
              id="staff-personal-email"
              type="email"
              autoComplete="email"
              required
              value={personalEmail}
              onChange={event => setPersonalEmail(event.target.value)}
              style={inputStyle}
            />

            <p style={{ color: '#aab7cc', fontSize: '13px', marginTop: '-8px' }}>
              Use an email address you can access. Verification codes and future staff mailbox recovery details will be sent here, not to your TradeVanta work mailbox.
            </p>

            <label htmlFor="staff-password">Create password</label>
            <input
              id="staff-password"
              type="password"
              autoComplete="new-password"
              minLength={12}
              required
              value={password}
              onChange={event => setPassword(event.target.value)}
              style={inputStyle}
            />

            <label htmlFor="staff-password-confirm">Confirm password</label>
            <input
              id="staff-password-confirm"
              type="password"
              autoComplete="new-password"
              minLength={12}
              required
              value={confirm}
              onChange={event => setConfirm(event.target.value)}
              style={inputStyle}
            />

            <p style={{ color: '#aab7cc', fontSize: '13px' }}>
              Use at least 12 characters. Your administrator account may require authenticator-based MFA before you can access its workspace.
            </p>

            <button type="submit" disabled={busy} style={buttonStyle}>
              {busy ? 'Submitting...' : 'Continue to email verification'}
            </button>
          </form>
        )}

        {ready && !success && stage === 'verify' && (
          <form onSubmit={submitCode}>
            <p style={{ color: '#aab7cc', fontSize: '13px' }}>
              Enter the six-digit code sent to <strong>{maskedEmail}</strong>. The code expires after five minutes.
            </p>

            <label htmlFor="staff-email-code">Verification code</label>
            <input
              id="staff-email-code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              required
              value={code}
              onChange={event => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
              style={{ ...inputStyle, textAlign: 'center', letterSpacing: '8px', fontSize: '22px' }}
            />

            <button type="submit" disabled={busy} style={buttonStyle}>
              {busy ? 'Verifying...' : 'Verify personal email'}
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={resendCode}
              style={{
                ...buttonStyle,
                marginTop: '12px',
                border: '1px solid #34445f',
                background: 'transparent',
                color: '#8bb8ff',
              }}
            >
              {busy ? 'Please wait...' : 'Resend verification code'}
            </button>
          </form>
        )}

        {ready && !success && stage === 'company' && (
          <div>
            <p style={{ color: '#aab7cc', fontSize: '13px' }}>
              Your personal email has been verified. Your staff account will remain pending until your TradeVanta company mailbox is provisioned and its inbox is verified.
            </p>
            <button
              type="button"
              disabled={busy || !continuationToken}
              onClick={startCompanyVerification}
              style={buttonStyle}
            >
              {busy ? 'Preparing mailbox...' : 'Retry company mailbox setup'}
            </button>
          </div>
        )}

        {ready && !success && stage === 'company-verify' && (
          <form onSubmit={submitCompanyCode}>
            <p style={{ color: '#aab7cc', fontSize: '13px' }}>
              Your company mailbox has been prepared. Sign in to that mailbox and enter the six-digit verification code sent to <strong>{companyMaskedEmail || 'your TradeVanta company email'}</strong>. Your staff account will not be activated until this code is verified.
            </p>

            <label htmlFor="staff-company-email-code">Company email verification code</label>
            <input
              id="staff-company-email-code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              required
              value={code}
              onChange={event => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
              style={{ ...inputStyle, textAlign: 'center', letterSpacing: '8px', fontSize: '22px' }}
            />

            <button type="submit" disabled={busy || !companyChallengeId} style={buttonStyle}>
              {busy ? 'Verifying...' : 'Verify company email and activate account'}
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={resendCompanyCode}
              style={{
                ...buttonStyle,
                marginTop: '12px',
                border: '1px solid #34445f',
                background: 'transparent',
                color: '#8bb8ff',
              }}
            >
              {busy ? 'Please wait...' : 'Resend company verification code'}
            </button>
          </form>
        )}

        {success && (
          <p style={{ textAlign: 'center', marginTop: '24px' }}>
            <a href="/admin-portal/sign-in" style={{ color: '#8bb8ff' }}>
              Continue to Administrator / Staff Sign In
            </a>
          </p>
        )}

        {!ready && !success && (
          <p style={{ textAlign: 'center', marginTop: '24px' }}>
            <a href="/" style={{ color: '#8bb8ff' }}>
              Return to TradeVanta
            </a>
          </p>
        )}
      </section>
    </main>
  );
}
