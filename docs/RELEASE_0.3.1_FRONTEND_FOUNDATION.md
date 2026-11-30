# Release 0.3.1 — Frontend source foundation

Added minimal Next.js 14/React 18 scaffold, responsive starter styles, page and anchors. Existing approved HTML preview is preserved. Subscriber workspace, auth, admin, API data binding and full UI are not yet integrated. Lockfile and build blocked by unavailable npm registry/cache; verify in network-enabled CI.

## Incremental interface integration
- Copied the approved public-pages-enabled HTML interface into `frontend/public/tradevanta/index.html`.
- Next.js root page now hosts that approved interface in a full-viewport iframe. This preserves its interface and avoids replacing it with a scaffold redesign.
- This is a packaging/hosting integration, not a migration of the HTML interface into React components. Backend API interactions remain those contained in the HTML and require browser/backend runtime validation.
