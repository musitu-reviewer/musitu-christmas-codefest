# MUSITU Christmas Codefest 2026/27

Source for the event platform of MUSITU Christmas Codefest, an international online build event.

**Event:** 2–12 January 2027 · **Timezone:** Africa/Harare (UTC+2) · **Support:** support@mftintelligence.com

## Status

The public website is deployed to the Cloudflare Pages staging preview:

- https://staging.musitu-christmas-codefest.pages.dev
- Deployment preview: https://725a5a4f.musitu-christmas-codefest.pages.dev

The staging Supabase project is `musitu-christmas-codefest-staging` in London (`eu-west-2`). All four committed migrations are applied and the staging schema/security checks have been verified. The staging deployment workflow and CI have passed.

**This is not a production launch.** Google and GitHub OAuth credentials still need to be configured and tested. Manual device/accessibility acceptance, backup/restore and rollback rehearsals, and qualified Zimbabwean legal review remain outstanding. The privacy policy, terms and code of conduct are drafts. Registration remains closed. The separate production-candidate Supabase project and production hosting have not been changed. See [the launch runbook](docs/LAUNCH.md) for the verified state and release gates.

This first release covers the public website, legal-page drafts, Google and GitHub sign-in, and participant registration. Teams, project submission, the organiser area and event email are not part of this release; they follow in separate pull requests.

## Repository map

- `config/event.json`: event facts, tracks, programme, FAQ and judging rubric.
- `web/`: public pages, participant dashboard and styles.
- `supabase/migrations/`: tables, row level security and database functions.
- `tests/`: unit, database and browser tests.
- `scripts/`: build and test automation.
- `docs/`: decisions, defect register, launch runbook and operations.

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

For the database and browser tests, set `PGHOST`, `PGUSER` and `PGPASSWORD` for a disposable PostgreSQL
server, or install the PostgreSQL server tools locally. Never run tests against a hosted project.

The build reads `SUPABASE_URL`, `SUPABASE_ANON_KEY` (publishable key only) and `SITE_URL`; see
`.env.example`. Without the first two, the site displays that sign-in is not connected.
