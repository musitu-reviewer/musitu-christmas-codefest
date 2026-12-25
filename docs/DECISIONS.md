# Architecture and event decisions

Current as of 25 December 2026.

## Approved event facts

- MUSITU Christmas Codefest 2026/27, organised by MUSITU. Support: support@mftintelligence.com.
- Event 2–12 January 2027, Africa/Harare (UTC+2). Build opens 2 January 00:00; submissions close 9 January 23:59:59;
  judging ends 12 January 17:00; results are announced 12 January 18:00. These times are organiser-approved.
- Registration window: 24 December 2026 00:00 through 9 January 2027 23:59:59 CAT. The opening timestamp is now in the past; registration remains technically closed until legal review, provider setup and acceptance checks pass.
- Targets, not achieved figures: 2,000 registrations, 1,000 active builders, 500 submissions.
- Eight tracks and the judging weights are in `config/event.json`.
- Three winning teams, at most four people per team, solo entry allowed.
- Eligibility: entrants must be at least 18 years old. International participation is permitted wherever lawful. Under-18 entries are not eligible; guardian consent does not waive the minimum age.
- Ordinary participant records must be deleted or anonymised by 12 July 2027 (six months after results), except minimum winner, prize, audit or legal records retained only as necessary and documented. This is an approved organiser policy, not a statement of statutory retention.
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

1. Final privacy policy, terms and code of conduct, after legal review.
2. Prizes, judges, appeals and the late-submission policy.
3. Hosting provider and domain attachment.
4. Implementation of age attestation and the six-month retention/deletion workflow, including legal review of exceptions.
