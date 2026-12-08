# 0014. Ship two hardened containers, with nginx serving the SPA and proxying the API

- **Status:** Accepted
- **Date:** 2026-12-08

## Context

Reviewers need to run the whole app with one command, and the setup should resemble a
production deployment. The browser must reach the API on the **same origin**
([0002](0002-backend-for-frontend.md)). The BFF rate-limits by client IP
([0009](0009-http-api-conventions.md)), so the IP it sees must be trustworthy.

## Decision

`docker compose up --build` builds and runs two images. Only nginx is published (on :8080).

**Server image** (`apps/server/Dockerfile`):

- multi-stage: `deps`, then `build` (tsdown), then `runtime`, on `node:26.14-alpine3.25`
- the runtime holds only production dependencies and the 27 kB bundle
- `npm ci --ignore-scripts`, so no dependency scripts run during the build
- npm is removed from the runtime, so nothing can be installed at runtime
- runs as `USER node`, with an exec-form `CMD ["node", …]` so `SIGTERM` reaches Node directly
- `HEALTHCHECK` on `/health/live`, not readiness, so an upstream outage doesn't restart a
  healthy container

**Web image** (`apps/web/Dockerfile`):

- the build stage type-checks and bundles
- the runtime is `nginxinc/nginx-unprivileged:1.30-alpine3.24` (uid 101, port 8080)
- nginx serves the SPA:
  - hashed `/assets/` are `immutable` for a year, and the shell is `no-cache`
  - unknown paths fall back to the SPA
  - gzip is enabled
  - a strict CSP with no `'unsafe-inline'`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`
    and COOP
- nginx proxies `/api/` and `/docs` to the BFF:
  - It **overwrites** `X-Forwarded-For` with `$remote_addr`, so clients can't spoof the IP
    the BFF trusts (`TRUST_PROXY=true`).
  - It passes on or generates `X-Request-Id`.
  - It re-resolves the `server` hostname every 10s through Docker's DNS, so a restarted BFF
    container is picked up.

**Compose hardening, for both services:**

- `read_only: true`, with a `tmpfs` at `/tmp` for nginx
- `cap_drop: [ALL]` and `no-new-privileges`
- `restart: unless-stopped`
- `init: true` for the BFF
- The BFF isn't published to the host. `web` starts only once the BFF is healthy.
- Settings can be overridden from the shell or a `.env` file.

Image tags are pinned to a minor version plus the Alpine release, written as literal `FROM`
lines so Dependabot can update them (Step 14).

## Consequences

- One command gives a production-like stack, verified end to end:
  - both containers healthy
  - the real-browser flow passing with no console or CSP errors
  - a spoofed `X-Forwarded-For` not reaching the BFF
  - `docker compose stop` shutting down gracefully in under 1s, with exit code 0
- The server image is about 311 MB, of which 252 MB is the Node 26 base image (mostly the Node
  binary). The web image is about 93 MB. A distroless or "copy the Node binary" base could save
  a little, but would complicate health checks and debugging.
- The nginx config is written for Compose (the `server` hostname and Docker's DNS at
  127.0.0.11). Other platforms, such as Kubernetes, would supply their own config or put an
  ingress in front.
- In production, TLS terminates in front of nginx (a load balancer or ingress), where HSTS
  would also be set.

## Notes

- 2026-12-08: the web image tracks nginx's **stable** line (even minor versions, e.g. 1.30).
  Dependabot proposed 1.31, which is **mainline**, because it reads tags as plain semver.
  `.github/dependabot.yml` now ignores the odd mainline minors for
  `nginxinc/nginx-unprivileged`, so only stable updates are proposed (the next one is 1.32).
