# Architecture and event decisions

Current as of 25 December 2026.

## Approved event facts

- MUSITU Christmas Codefest 2026/27, organised by MUSITU. Support: support@mftintelligence.com.
- Event 2–12 January 2027, Africa/Harare (UTC+2). Build 2–9 January, submissions due 9 January,
  judging 10–12 January, results 12 January.
- Targets, not achieved figures: 2,000 registrations, 1,000 active builders, 500 submissions.
- Eight tracks and the judging weights are in `config/event.json`.
- Three winning teams, at most four people per team, solo entry allowed.
- Kiro is optional and never affects eligibility, judging or winning.

## First release boundary (issue #11)

Website, legal-page drafts, Google and GitHub sign-in, registration, registration-only migration,
tests and CI. Teams, submissions, organiser tools and event email follow in their own pull requests,
each adding a new migration after `0001_registration.sql`.

Email-link sign-in is left out because the boundary names Google and GitHub only. People recover access
through their Google or GitHub account, and no email provider is needed to open registration. Add it
back if participants without either account must be able to register.

## Architecture

| Concern | Choice | Reason |
|---|---|---|
| Public site | Static HTML built from one JSON configuration | Small, cacheable, no client framework. Only the dashboard loads script. |
| Identity | Supabase Auth, Google and GitHub, via `@supabase/auth-js` (PKCE) | Maintained library; no passwords to store. |
| Data | Supabase PostgreSQL with committed migrations | Constraints and row level security. |
| Writes | Database functions only | Browsers have no direct table writes; rules are enforced in one place. |
| CI | GitHub Actions: types, lint, unit, database, browser, audit, CodeQL, secret scan | Reproducible evidence. |

Event times exist both in `config/event.json` and in the `event_settings` row. Change them together.

## Still to be decided by the organiser

1. Exact registration, deadline, judging and results times. The current times are provisional.
2. Eligibility, minimum age and guardian consent, any country restrictions, appeals.
3. Final privacy policy, terms and code of conduct, after legal review.
4. Data retention and deletion.
5. Prizes, judges and the late-submission policy.
6. Hosting provider and domain.
