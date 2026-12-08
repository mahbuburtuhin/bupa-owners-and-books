# syntax=docker/dockerfile:1
# Build context: the repository root (see docker-compose.yml).
# Image tags are literal (not ARGs) so Dependabot can keep them up to date.

# ---- deps: dependencies for the build (server + shared contract only) -----------------
FROM node:26.14-alpine3.25 AS deps
WORKDIR /app
# Every workspace manifest is needed for `npm ci` to match the lockfile.
COPY package.json package-lock.json .npmrc ./
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
COPY e2e/package.json e2e/
# --ignore-scripts: no dependency or lifecycle scripts run during the build (supply chain).
RUN npm ci --ignore-scripts --no-audit --no-fund -w @bupa/server -w @bupa/shared

# ---- build: bundle the server (the shared contract is inlined) ------------------------
FROM deps AS build
COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/server apps/server
RUN npm run build -w @bupa/server

# ---- runtime: production dependencies + the bundle, as a non-root user ----------------
FROM node:26.14-alpine3.25 AS runtime
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3000
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
COPY e2e/package.json e2e/
# Then remove npm: nothing is ever installed at runtime, so it is only attack surface. (It lives
# in the base image layer, so this doesn't shrink the image; it just makes npm unavailable.)
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund -w @bupa/server \
    && npm cache clean --force \
    && rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx /root/.npm
COPY --from=build /app/apps/server/dist apps/server/dist

USER node
EXPOSE 3000
# Liveness only: an unhealthy upstream must not mark the container unhealthy (ADR 0009).
HEALTHCHECK --interval=15s --timeout=3s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/health/live >/dev/null || exit 1
# Exec form, not `npm start`, so SIGTERM reaches Node and graceful shutdown runs.
CMD ["node", "--enable-source-maps", "apps/server/dist/server.mjs"]
