# syntax=docker/dockerfile:1
# Build context: the repository root (see docker-compose.yml).
# Image tags are literal (not ARGs) so Dependabot can keep them up to date.

# ---- build: type-check and bundle the SPA ---------------------------------------------
FROM node:26.14-alpine3.25 AS build
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
COPY e2e/package.json e2e/
# The root workspace provides TypeScript for the type-check in `npm run build`.
RUN npm ci --ignore-scripts --no-audit --no-fund -w @bupa/web -w @bupa/shared --include-workspace-root
COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/web apps/web
RUN npm run build -w @bupa/web

# ---- runtime: static files served by nginx as a non-root user (uid 101, port 8080) ----
FROM nginxinc/nginx-unprivileged:1.31-alpine3.24 AS runtime
COPY apps/web/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY apps/web/nginx/security-headers.conf /etc/nginx/snippets/security-headers.conf
COPY --from=build /app/apps/web/dist /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8080/healthz >/dev/null || exit 1
