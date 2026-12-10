'use client';

import { useState } from 'react';

type Stage = 'login' | 'email-otp' | 'mfa' | 'setup' | 'setup-verify' | 'password-change';

const PRIVILEGED_ROLES = [
  'SUPER_ADMIN',
  'PLATFORM_ADMIN',
  'FINANCE_ADMIN',
  'SUPPORT_MANAGER',
  'EMAIL_ADMIN',
  'INTELLIGENCE_ADMIN',
  'TECHNICAL_ADMIN',
  'BROKER_ADMIN',
];

export default function AdminSignInPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [code, setCode] = useState('');
  const [challengeToken, setChallengeToken] = useState('');
  const [emailChallengeId, setEmailChallengeId] = useState('');
  const [maskedEmail, setMaskedEmail] = useState('');
  const [accessToken, setAccessToken] = useState('');
  const [setupSecret, setSetupSecret] = useState('');
  const [setupUri, setSetupUri] = useState('');
  const [stage, setStage] = useState<Stage>('login');
  const [message, setMessage] = useState(
    'Sign in with your authorized TradeVanta administrator or staff account.',
  );
  const [busy, setBusy] = useState(false);

  function apiBase() {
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

  async function request(path: string, options: RequestInit = {}, token?: string) {
    const base = apiBase();
    if (!base) throw new Error('The backend API address is unavailable.');

    const headers = new Headers(options.headers);
    headers.set('Content-Type', 'application/json');
    if (token) headers.set('Authorization', `Bearer ${token}`);

    const response = await fetch(`${base}${path}`, {
      ...options,
      headers,
      credentials: 'include',
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(
        Array.isArray(data.message)
          ? data.message.join(' ')
          : data.message || `Request failed (${response.status}).`,
      );
    }

    return data;
  }

  async function establishSession(
    token: string,
    suppliedRoles: any[] = [],
    mfaMethod: 'email' | 'authenticator' | null = null,
    mustChangePassword = false,
  ) {
    setAccessToken(token);
    sessionStorage.setItem('tv_access_token', token);

    const roleKeys = suppliedRoles.map((item: any) =>
      typeof item === 'string' ? item : item.role?.key || item.key || '',
    );

    // Complete mandatory Super Admin authenticator setup before any
    // forced password-change screen; the backend enforces this order too.
    const isSuperAdmin = roleKeys.includes('SUPER_ADMIN');

    if (isSuperAdmin && mfaMethod !== 'authenticator') {
      const setup = await request(
        '/auth/mfa/setup',
        { method: 'POST', body: '{}' },
        token,
      );

      setSetupSecret(setup.secret);
      setSetupUri(setup.otpauthUrl);
      setCode('');
      setStage('setup-verify');
      setMessage('Set up your authenticator app and enter its current six-digit code.');
      return;
    }

    if (mustChangePassword) {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setStage('password-change');
      setMessage('For security, you must set a new password before accessing the administrator workspace.');
      return;
    }

    const me = await request('/auth/me', {}, token);
    const actualRoles = (me.roles || []).map(
      (item: any) => item.role?.key || item.key || '',
    );
    const staffRoles = actualRoles.filter(
      (role: string) => role && role !== 'SUBSCRIBER',
    );

    if (!staffRoles.length) {
      sessionStorage.removeItem('tv_access_token');
      setAccessToken('');
      throw new Error(
        'This portal is restricted to authorized administrator and staff accounts.',
      );
    }

    const actualPrivileged = staffRoles.some((role: string) =>
      PRIVILEGED_ROLES.includes(role),
    );

    if (staffRoles.includes('SUPER_ADMIN') && me.mfaEnabled !== true) {
      throw new Error('Super Admin authenticator MFA must be enabled before access is granted.');
    }

    setMessage('Authentication verified. Opening your administrator workspace...');
    window.location.assign('/admin-portal/dashboard');
  }

  async function submitLogin(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage('Authenticating your account...');

    try {
      const data = await request('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });

      if (data.emailCodeRequired) {
        setEmailChallengeId(data.challengeId);
        setMaskedEmail(data.maskedEmail || 'your verified staff email');
        setCode('');
        setStage('email-otp');
        setMessage('A six-digit sign-in code has been sent to your verified staff email.');
        return;
      }

      if (data.mfaRequired) {
        setChallengeToken(data.challengeToken);
        setStage('mfa');
        setMessage('Enter the current code from your registered Super Admin authenticator app.');
        return;
      }

      if (!data.accessToken) {
        throw new Error('The authentication service did not return an access token.');
      }

      await establishSession(data.accessToken, data.user?.roles || [], null, data.user?.mustChangePassword === true);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Sign-in failed.');
    } finally {
      setBusy(false);
    }
  }

  async function submitMfa(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!/^\d{6,8}$/.test(code.trim())) {
      setMessage('Enter a valid authenticator code.');
      return;
    }

    setBusy(true);
    setMessage('Verifying your authenticator code...');

    try {
      const data = await request('/auth/mfa/challenge', {
        method: 'POST',
        body: JSON.stringify({
          challengeToken,
          code: code.trim(),
        }),
      });

      if (!data.accessToken) {
        throw new Error('The MFA response did not include an access token.');
      }

      await establishSession(data.accessToken, data.user?.roles || [], 'authenticator', data.user?.mustChangePassword === true);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'MFA verification failed.');
    } finally {
      setBusy(false);
    }
  }

  async function submitEmailCode(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!/^\\d{6}$/.test(code.trim())) {
      setMessage('Enter the six-digit code sent to your staff email.');
      return;
    }

    setBusy(true);
    setMessage('Verifying your email sign-in code...');

    try {
      const data = await request('/auth/email-code/verify', {
        method: 'POST',
        body: JSON.stringify({
          challengeId: emailChallengeId,
          code: code.trim(),
        }),
      });

      if (!data.accessToken) {
        throw new Error('The email verification response did not include an access token.');
      }

      await establishSession(data.accessToken, data.user?.roles || [], 'email', data.user?.mustChangePassword === true);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Email verification failed.');
    } finally {
      setBusy(false);
    }
  }

  async function resendEmailCode() {
    if (!emailChallengeId) return;

    setBusy(true);
    setMessage('Requesting a new sign-in code...');

    try {
      const data = await request('/auth/email-code/resend', {
        method: 'POST',
        body: JSON.stringify({ challengeId: emailChallengeId }),
      });

      if (!data.challengeId) {
        throw new Error('The server did not return a new email challenge.');
      }

      setEmailChallengeId(data.challengeId);
      setMaskedEmail(data.maskedEmail || maskedEmail);
      setCode('');
      setMessage('A new six-digit code has been sent to your verified staff email.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not resend the code.');
    } finally {
      setBusy(false);
    }
  }

  async function submitPasswordChange(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (newPassword.length < 12) {
      setMessage('Your new password must contain at least 12 characters.');
      return;
    }

    if (newPassword !== confirmNewPassword) {
      setMessage('The new password and confirmation do not match.');
      return;
    }

    setBusy(true);
    setMessage('Updating your password and securing your account...');

    try {
      const result = await request(
        '/auth/change-password',
        {
          method: 'POST',
          body: JSON.stringify({ currentPassword, newPassword }),
        },
        accessToken,
      );

      if (result.passwordChanged !== true || result.sessionsRevoked !== true) {
        throw new Error('The server did not confirm the password change and session revocation.');
      }

      sessionStorage.removeItem('tv_access_token');
      setAccessToken('');
      setPassword('');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setCode('');
      setStage('login');
      setMessage('Your password has been changed and all sessions revoked. Sign in again with your new password.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Password change failed.');
    } finally {
      setBusy(false);
    }
  }

  async function verifySetup(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!/^\d{6}$/.test(code.trim())) {
      setMessage('Enter the current six-digit authenticator code.');
      return;
    }

    setBusy(true);
    setMessage('Enabling and verifying administrator MFA...');

    try {
      const result = await request(
        '/auth/mfa/verify-setup',
        {
          method: 'POST',
          body: JSON.stringify({ code: code.trim() }),
        },
        accessToken,
      );

      if (result.enabled !== true) {
        throw new Error('The server did not confirm MFA activation.');
      }

      // The current session was issued before authenticator MFA was enabled.
      // Do not reuse it: require a fresh password + authenticator sign-in.
      sessionStorage.removeItem('tv_access_token');
      setAccessToken('');
      setCode('');
      setStage('login');
      setMessage(
        'Authenticator MFA is now enabled. Please sign in again with your password and authenticator code.'
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'MFA setup failed.');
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
          TRADEVANTA · PRIVATE PORTAL
        </p>

        <h1 style={{ marginTop: 0, textAlign: 'center' }}>
          Administrator / Staff Sign In
        </h1>

        <p role="status" aria-live="polite">{message}</p>

        {stage === 'login' && (
          <form onSubmit={submitLogin}>
            <label htmlFor="admin-email">Work email</label>
            <input
              id="admin-email"
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={event => setEmail(event.target.value)}
              style={inputStyle}
            />

            <label htmlFor="admin-password">Password</label>
            <input
              id="admin-password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={event => setPassword(event.target.value)}
              style={inputStyle}
            />

            <button type="submit" disabled={busy} style={buttonStyle(busy)}>
              {busy ? 'Signing in...' : 'Sign in securely'}
            </button>

            <p style={{ textAlign: 'center', marginTop: '20px' }}>
              <a href="/auth/reset-password" style={linkStyle}>
                Forgot your password?
              </a>
            </p>
          </form>
        )}

        {stage === 'email-otp' && (
          <form onSubmit={submitEmailCode}>
            <p style={{ color: '#aab7cc', fontSize: '13px' }}>
              Enter the six-digit code sent to <strong>{maskedEmail}</strong>.
              The code expires after five minutes and can only be used once.
            </p>

            <label htmlFor="staff-email-code">Six-digit email code</label>
            <input
              id="staff-email-code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              pattern="[0-9]{6}"
              required
              value={code}
              onChange={event => setCode(event.target.value.replace(/\\D/g, '').slice(0, 6))}
              style={inputStyle}
            />

            <button type="submit" disabled={busy} style={buttonStyle(busy)}>
              {busy ? 'Verifying...' : 'Verify email and continue'}
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={resendEmailCode}
              style={{ ...buttonStyle(busy), marginTop: '10px', background: '#263750' }}
            >
              {busy ? 'Please wait...' : 'Resend email code'}
            </button>
          </form>
        )}

        {stage === 'mfa' && (
          <form onSubmit={submitMfa}>
            <label htmlFor="admin-mfa-code">Authenticator code</label>
            <input
              id="admin-mfa-code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={8}
              required
              value={code}
              onChange={event => setCode(event.target.value)}
              style={inputStyle}
            />

            <button type="submit" disabled={busy} style={buttonStyle(busy)}>
              {busy ? 'Verifying...' : 'Verify and continue'}
            </button>
          </form>
        )}

        {stage === 'password-change' && (
          <form onSubmit={submitPasswordChange}>
            <p style={{ color: '#aab7cc', fontSize: '13px' }}>
              Your administrator account requires a new password before workspace access.
              Use at least 12 characters and do not reuse your current password.
            </p>

            <label htmlFor="forced-current-password">Current password</label>
            <input
              id="forced-current-password"
              type="password"
              autoComplete="current-password"
              required
              value={currentPassword}
              onChange={event => setCurrentPassword(event.target.value)}
              style={inputStyle}
            />

            <label htmlFor="forced-new-password">New password</label>
            <input
              id="forced-new-password"
              type="password"
              autoComplete="new-password"
              minLength={12}
              required
              value={newPassword}
              onChange={event => setNewPassword(event.target.value)}
              style={inputStyle}
            />

            <label htmlFor="forced-confirm-password">Confirm new password</label>
            <input
              id="forced-confirm-password"
              type="password"
              autoComplete="new-password"
              minLength={12}
              required
              value={confirmNewPassword}
              onChange={event => setConfirmNewPassword(event.target.value)}
              style={inputStyle}
            />

            <button type="submit" disabled={busy} style={buttonStyle(busy)}>
              {busy ? 'Updating password...' : 'Change password securely'}
            </button>
          </form>
        )}

        {stage === 'setup-verify' && (
          <form onSubmit={verifySetup}>
            <p style={{ color: '#aab7cc', fontSize: '13px' }}>
              Add this account to your authenticator application. Keep the
              setup key private.
            </p>

            <label>Authenticator setup key</label>
            <div style={secretStyle}>{setupSecret}</div>

            <label>Authenticator setup URI</label>
            <div style={secretStyle}>{setupUri}</div>

            <label htmlFor="setup-mfa-code">Current six-digit code</label>
            <input
              id="setup-mfa-code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              required
              value={code}
              onChange={event => setCode(event.target.value)}
              style={inputStyle}
            />

            <button type="submit" disabled={busy} style={buttonStyle(busy)}>
              {busy ? 'Enabling MFA...' : 'Verify and enable MFA'}
            </button>
          </form>
        )}

        <p style={{
          color: '#8292aa',
          fontSize: '12px',
          textAlign: 'center',
          marginTop: '24px',
        }}>
          Authorized staff access only. All permissions are enforced by the
          TradeVanta backend.
        </p>
      </section>
    </main>
  );
}

const linkStyle: React.CSSProperties = { color: '#8bb8ff' };

const secretStyle: React.CSSProperties = {
  padding: '12px',
  margin: '8px 0 18px',
  border: '1px solid #34445f',
  borderRadius: '6px',
  background: '#0b1426',
  overflowWrap: 'anywhere',
  fontFamily: 'monospace',
  fontSize: '12px',
  userSelect: 'all',
};

function buttonStyle(busy: boolean): React.CSSProperties {
  return {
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
}
