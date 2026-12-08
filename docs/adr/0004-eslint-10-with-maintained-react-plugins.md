# 0004. Use ESLint 10 with @eslint-react and jsx-a11y-x

- **Status:** Accepted
- **Date:** 2026-12-08

## Context

- When installing ESLint 9, npm reported: "This version is no longer supported".
- The usual React plugins don't support ESLint 10 (checked 2026-12-08):
  `eslint-plugin-react` peers `eslint ^9.7` and `eslint-plugin-jsx-a11y` peers `eslint ^9`.
- The brief asks for "production quality" and "industry best practices". Starting a new
  project on an unsupported linter contradicts that.

## Options considered

1. **Stay on ESLint 9** with `eslint-plugin-react`, `eslint-plugin-react-hooks` and
   `eslint-plugin-jsx-a11y`. These are familiar, but the linter is end-of-life and every
   install prints a deprecation warning.
2. **ESLint 10 with the old plugins via `--legacy-peer-deps`.** This hides real
   incompatibilities and isn't acceptable.
3. **ESLint 10 with maintained plugins that support it.**

## Decision

We will use **ESLint 10** with a flat config built with `defineConfig` from `eslint/config`
(`tseslint.config()` is deprecated):

- `typescript-eslint` recommended rules for all code
- `@eslint-react/eslint-plugin` (`recommended-typescript`) for the web app. It already includes
  the Rules of Hooks and `exhaustive-deps` checks, so `eslint-plugin-react-hooks` is **not**
  added. Adding it reported every hooks error twice.
- `eslint-plugin-jsx-a11y-x`, the eslint-community fork of jsx-a11y, for the web app
- `eslint-config-prettier` last, so formatting is left to Prettier

We verified this with a deliberately broken component (a conditional hook, an `<img>` without
`alt`, and a clickable `<div>`): each problem is reported exactly once.

## Consequences

- The toolchain is supported, there are no deprecation warnings, and each problem is reported
  once.
- `jsx-a11y-x` is younger (0.x) and less widely used (about 0.8M weekly downloads versus about
  66M for the original). The axe accessibility checks in the component tests (Step 11) act as a
  runtime safety net.
- Rule names differ from the widely known ones (`@eslint-react/*`, `jsx-a11y-x/*`).
- Revisit if `eslint-plugin-jsx-a11y` gains ESLint 10 support.
