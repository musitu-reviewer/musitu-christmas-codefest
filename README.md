# MUSITU Christmas Codefest 2026/27

Production platform source for the international online event organised by MUSITU.

**Event:** 2–12 January 2027 · **Timezone:** Africa/Harare (UTC+2) · **Support:** support@mftintelligence.com

## Status

This repository is under active implementation. Open pull requests contain the initial database and web application milestones. The platform is not approved for production registration until real Supabase Auth, OAuth providers, email delivery, hosting, policy review and end-to-end acceptance are completed.

## Repository map

- `config/event.json` — centrally managed event facts, eight tracks, programme, FAQ and judging rubric.
- `web/` — public pages, participant dashboard, organiser UI and styles.
- `supabase/migrations/` — relational schema, RLS and server-side operations.
- `tests/` — unit, database and browser tests.
- `scripts/` — build and test automation.
- `docs/` — architecture decisions, defect register and operations.

## Development

Requirements: Node.js 22.18+, PostgreSQL 16 and Playwright Chromium for browser tests.

```sh
npm ci
npm run typecheck
npm run lint
npm run test:unit
npm run test:db
npm run test:e2e
npm run build
```

For the database suite, set `PGHOST`, `PGUSER` and `PGPASSWORD` for a disposable PostgreSQL instance, or install local PostgreSQL server tools. Never run tests against production.

## Environment

The static build consumes `SUPABASE_URL`, `SUPABASE_ANON_KEY` (publishable key only) and `SITE_URL`. The service-role key and email-provider secrets are server-only and must never be exposed in browser assets.

## Documentation

- [Launch runbook](docs/LAUNCH.md)
- [Architecture and decisions](docs/DECISIONS.md)
- [Defect register](docs/DEFECT_REGISTER.md)
- [Operations](docs/OPERATIONS.md)

See the open GitHub issues and pull requests for milestone state. No test, integration, legal approval or deployment should be treated as complete without recorded evidence.
