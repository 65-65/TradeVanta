'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

type AccessProfile = {
  userId: string;
  roles: { key: string; name: string }[];
  permissions: string[];
};

export default function AdminDashboardPage() {
  const router = useRouter();
  const [profile, setProfile] = useState<AccessProfile | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    async function loadAccess() {
      const token = sessionStorage.getItem('tv_access_token');

      if (!token) {
        router.replace('/admin-portal/sign-in');
        return;
      }

      const rawApiBase =
        sessionStorage.getItem('tv_api_base') ||
        process.env.NEXT_PUBLIC_API_BASE_URL ||
        window.location.origin.replace('-3000.app.github.dev', '-4000.app.github.dev');
      const normalizedApiBase = rawApiBase.replace(/\/+$/, '');
      const apiBase = normalizedApiBase.endsWith('/api/v1')
        ? normalizedApiBase
        : `${normalizedApiBase}/api/v1`;

      try {
        const response = await fetch(`${apiBase}/admin/me/access`, {
          headers: { Authorization: `Bearer ${token}` },
          credentials: 'include',
        });

        if (response.status === 401) {
          sessionStorage.removeItem('tv_access_token');
          router.replace('/admin-portal/sign-in');
          return;
        }

        if (!response.ok) {
          throw new Error(
            response.status === 403
              ? 'Your account is not authorized to access the administrator workspace.'
              : 'Unable to load your administrator access profile.'
          );
        }

        const data = await response.json();

        if (!data.roles?.length || data.roles.every((role: { key: string }) => role.key === 'SUBSCRIBER')) {
          sessionStorage.removeItem('tv_access_token');
          router.replace('/admin-portal/sign-in');
          return;
        }

        if (active) setProfile(data);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'A connection error occurred.');
      } finally {
        if (active) setLoading(false);
      }
    }

    loadAccess();
    return () => { active = false; };
  }, [router]);

  function signOut() {
    sessionStorage.removeItem('tv_access_token');
    router.replace('/admin-portal/sign-in');
  }

  const can = (permission: string) => profile?.permissions.includes(permission) ?? false;

  return (
    <main style={{ minHeight: '100vh', background: '#080d18', color: '#e8edf7', fontFamily: 'Arial, sans-serif' }}>
      <header style={{ height: 76, borderBottom: '1px solid #202b3d', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 5%', background: '#0c1423' }}>
        <div>
          <div style={{ fontSize: 21, fontWeight: 800, letterSpacing: 1 }}>TRADE<span style={{ color: '#20c997' }}>VANTA</span></div>
          <div style={{ color: '#8493a9', fontSize: 11, letterSpacing: 2, marginTop: 4 }}>ADMINISTRATOR PORTAL</div>
        </div>
        <button onClick={signOut} style={{ background: '#172338', color: '#dce6f5', border: '1px solid #34445d', borderRadius: 7, padding: '10px 16px', cursor: 'pointer' }}>Sign out</button>
      </header>

      <section style={{ maxWidth: 1150, margin: '0 auto', padding: '48px 24px' }}>
        <div style={{ color: '#20c997', fontSize: 12, letterSpacing: 2, marginBottom: 12 }}>SECURE WORKSPACE</div>
        <h1 style={{ fontSize: 30, margin: '0 0 10px' }}>Administrator Dashboard</h1>
        <p style={{ color: '#91a0b6', margin: 0 }}>Your workspace is governed by your assigned roles and server-verified permissions.</p>

        {loading && <p style={{ marginTop: 32, color: '#91a0b6' }}>Verifying your access profile…</p>}

        {error && (
          <div style={{ marginTop: 28, padding: 18, border: '1px solid #85444b', background: '#29171d', borderRadius: 9, color: '#ffb8bd' }}>
            {error}
          </div>
        )}

        {profile && (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(210px,1fr))', gap: 16, marginTop: 32 }}>
              <div style={{ background: '#111d30', border: '1px solid #263750', borderRadius: 10, padding: 22 }}>
                <div style={{ color: '#91a0b6', fontSize: 12 }}>ASSIGNED ROLES</div>
                <div style={{ fontSize: 30, fontWeight: 700, marginTop: 10 }}>{profile.roles.length}</div>
              </div>
              <div style={{ background: '#111d30', border: '1px solid #263750', borderRadius: 10, padding: 22 }}>
                <div style={{ color: '#91a0b6', fontSize: 12 }}>EFFECTIVE PERMISSIONS</div>
                <div style={{ fontSize: 30, fontWeight: 700, marginTop: 10 }}>{profile.permissions.length}</div>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(280px,1fr))', gap: 18, marginTop: 22 }}>
              <section style={{ background: '#111d30', border: '1px solid #263750', borderRadius: 10, padding: 22 }}>
                <h2 style={{ fontSize: 17, margin: '0 0 16px' }}>Your assigned roles</h2>
                {profile.roles.map(role => (
                  <div key={role.key} style={{ padding: '12px 0', borderTop: '1px solid #263750' }}>
                    <div style={{ fontWeight: 700 }}>{role.name}</div>
                    <div style={{ color: '#91a0b6', fontSize: 11, marginTop: 4 }}>{role.key}</div>
                  </div>
                ))}
              </section>

              <section style={{ background: '#111d30', border: '1px solid #263750', borderRadius: 10, padding: 22 }}>
                <h2 style={{ fontSize: 17, margin: '0 0 16px' }}>Authorized workspaces</h2>
                {[
                  ['Staff & Permissions', 'admin.staff.read'],
                  ['Legal Documents', 'admin.legal.manage'],
                  ['Subscriber Management', 'admin.subscribers.read'],
                  ['Payments & Finance', 'admin.payments.read'],
                  ['Platform Overview', 'admin.dashboard.read'],
                ].filter(([, permission]) => can(permission)).map(([name, permission]) => {
            const pageByName: Record<string, string> = {
              'Staff & Permissions': 'Staff & Permissions',
              'Legal Documents': 'Legal Documents',
              'Subscriber Management': 'Subscriber Management',
              'Payments & Finance': 'Payments & Finance',
              'Platform Overview': 'Admin Dashboard',
            };
            const page = pageByName[name];
            return (
              <button
                key={permission}
                type="button"
                onClick={() => window.location.assign(
                  `/tradevanta/index.html?area=admin&page=${encodeURIComponent(page)}`
                )}
                style={{
                  width: '100%',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '13px 14px',
                  marginTop: 8,
                  border: '1px solid var(--line, #334155)',
                  borderRadius: 8,
                  background: 'transparent',
                  color: 'inherit',
                  cursor: 'pointer',
                  textAlign: 'left',
                }}
              >
                <span>{name}</span>
                <span>AUTHORIZED →</span>
              </button>
            );
          })}
                {!profile.permissions.length && <p style={{ color: '#91a0b6' }}>No workspace permissions are currently assigned.</p>}
              </section>
            </div>

            <section style={{ background: '#111d30', border: '1px solid #263750', borderRadius: 10, padding: 22, marginTop: 18 }}>
              <h2 style={{ fontSize: 17, margin: '0 0 14px' }}>Permission details</h2>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {profile.permissions.map(permission => (
                  <span key={permission} style={{ background: '#1a2b40', border: '1px solid #30445f', borderRadius: 5, padding: '7px 10px', fontSize: 11, color: '#b9c8dc' }}>{permission}</span>
                ))}
              </div>
            </section>
          </>
        )}
      </section>
    </main>
  );
}
