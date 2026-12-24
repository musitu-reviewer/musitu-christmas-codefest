# Architecture and event decisions

Decision record current as of 24 December 2026. This document separates approved event facts from provisional implementation choices.

## Approved event configuration

- Product: MUSITU Christmas Codefest 2026/27; organiser: MUSITU.
- Event: 2–12 January 2027; timezone: Africa/Harare (UTC+2).
- Build: 2–9 January; submission deadline: 9 January; judging: 10–12 January; results: 12 January.
- Targets (not actual counts): 2,000 registrations, 1,000 active builders, 500 completed submissions.
- Eight tracks and judging weights are maintained in `config/event.json`.
- Three winning teams; maximum four members per team; solo entry allowed.
- Kiro is optional and cannot affect eligibility, judging or winning.
- Support: support@mftintelligence.com.

## Architecture choices

| Concern | Choice | Rationale / boundary |
|---|---|---|
| Public frontend | Static HTML generated from TypeScript/JavaScript source and central JSON configuration | Small payload, CDN-friendly, no unnecessary client framework/runtime. |
| Identity | Supabase Auth with Google, GitHub and email OTP | Managed OAuth/verification/recovery; no bespoke password handling. |
| Relational data | Supabase PostgreSQL with committed SQL migrations | Transactions, constraints, row-level security and auditable schema history. |
| Application boundary | Typed browser client calling narrowly granted PostgREST RPCs | Client has no direct table writes; security rules live in the database. |
| Email | PostgreSQL outbox plus server-side dispatcher and transactional provider | Durable retryable delivery; provider credentials never enter browser assets. |
| Hosting | Static hosting/CDN compatible with generated `dist/` and response headers | Provider selection and production DNS remain deployment decisions. |
| CI | GitHub Actions, Node 22, PostgreSQL 16, type/lint/unit/browser/database checks | Reproducible verification; do not claim provider integration from mocks. |

Browser sign-in uses the maintained `@supabase/auth-js` library (PKCE), bundled with esbuild; only the dashboard and organiser pages load script. Entries take links, not file uploads, which avoids hosting untrusted files.

## Configuration boundaries

Event facts are centrally configured in `config/event.json` and mirrored by the database's singleton `event_settings` row. Time-of-day values are provisional until organiser approval. Any future configuration update must keep public configuration and database settings consistent.

## Decisions still required from the organiser

1. Confirm exact registration opening/closing, submission deadline, judging and results times. Dates and timezone are approved; exact times are not.
2. Confirm eligibility, age/guardian requirements, geographic restrictions and disqualification/appeal process.
3. Approve final privacy notice, terms and code of conduct with appropriate legal review.
4. Confirm prize descriptions, amounts and fulfilment conditions before publishing any prize claim.
5. Confirm judges and conflict-of-interest process before naming anyone.
6. Approve late-submission policy and whether any grace period exists.
7. Confirm transactional email sender/domain and hosting provider.
8. Confirm data-retention period and deletion process with legal review.

No sponsor, judge, prize value, partnership, registration count or production deployment is assumed by this record.
