# MUSITU Christmas Codefest 2026/27

Source for the event platform of MUSITU Christmas Codefest, an international online build event.

**Event:** 2–12 January 2027 · **Timezone:** Africa/Harare (UTC+2) · **Support:** support@mftintelligence.com

## Status

The public website is deployed to the Cloudflare Pages staging preview:

- https://staging.musitu-christmas-codefest.pages.dev
- Deployment preview: https://725a5a4f.musitu-christmas-codefest.pages.dev

The designated staging Supabase project is `musitu-christmas-codefest-staging` (ref `xsafidbgrjkkxwzddysc`). Its baseline schema has four migrations applied, registration is closed, and the baseline encrypted backup was successfully restored into disposable PostgreSQL. The separate production-candidate Supabase project `aljommjuvlpohowpmuuh` is not part of staging work.

The approved eligibility policy is adults 18+ independently; ages 13–17 only with individually verified parent/legal-guardian consent and participant assent; under-13s excluded from ordinary OAuth registration. Guardian data is restricted and does not appear in public profiles. The owner-approved safeguarding pack and internal child-data DPIA are in `docs/`.

This is not a production launch. Registration remains closed. No real participant or guardian records are to be collected in staging. Staging implementation and acceptance must pass before any separate release decision. Do not merge or deploy until the Cloudflare Pages Git integration and production-branch behaviour are verified; no production deployment is authorised.

## Repository map

- `config/event.json`: event facts, tracks, programme, FAQ, eligibility and judging rubric.
- `web/`: public pages, participant dashboard and styles.
- `supabase/migrations/`: committed PostgreSQL schema, row-level security and database functions.
- `supabase/functions/`: version-controlled Edge Functions.
- `tests/`: unit, database and browser tests.
- `scripts/`: build and test automation.
- `docs/`: decisions, eligibility, consent, privacy, safeguarding, DPIA, release and operations procedures.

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

Database and browser tests use disposable PostgreSQL fixtures. Never run tests against a hosted project. Build variables are `SUPABASE_URL`, `SUPABASE_ANON_KEY` (publishable key only) and `SITE_URL`. Service-role keys and all provider secrets remain server-side.
