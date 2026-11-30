# Release 0.2.1 — Security and Interface Reconstruction

This release reconstructs the security/session capabilities missing from the supplied 0.2.0 baseline.

## Implemented in source
- Rotating refresh sessions persisted as SHA-256 token hashes; refresh token is delivered in an HttpOnly cookie scoped to `/api/v1/auth`.
- 15-minute default access JWT includes session ID; guard checks the live session, revocation/expiry and active user state on every authenticated request.
- Logout, logout-all, password reset revocation and refresh rotation.
- TOTP MFA setup/verify/disable and login challenge; MFA secret encrypted with AES-256-GCM.
- Five failed password attempts trigger a 15-minute account lock; repeated failed MFA codes also trigger a temporary lock.
- Privileged admin roles are blocked from protected routes until MFA is enabled; the MFA setup/verification endpoints remain available for initial enrollment.
- Subscriber-only public registration remains; no public admin role assignment.
- Audit events for authentication and MFA actions.

## Configuration
`MFA_ENCRYPTION_KEY` is mandatory: generate with `openssl rand -hex 32`. `REFRESH_TOKEN_TTL_DAYS` defaults to 30. Set `COOKIE_SECURE=true` behind HTTPS.

## Notes
The refresh token is not returned in JSON. Configure HTTPS, trusted proxy settings, CSRF protections appropriate to deployment, email provider delivery, backup/recovery and a security review before production. MFA recovery codes and device/session management UI are not included.
