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
| Public frontend | Static HTML generated from TypeScript/JavaScript source and central JSON configuration | CDN-friendly; no unnecessary client framework/runtime. |
| Identity | Official `@supabase/supabase-js` client; Google, GitHub and email OTP | SDK owns PKCE, session persistence, refresh, callback exchange and sign-out. |
| Relational data | Supabase PostgreSQL with committed SQL migrations | Transactions, constraints, row-level security and auditable schema history. |
| Application boundary | Browser SDK calls narrowly granted PostgREST RPCs | Client has no direct table writes; security rules live in the database. |
| Email | PostgreSQL outbox, server-only Resend dispatcher and scheduled GitHub Actions worker | Durable retries; credentials never enter browser assets. |
| Hosting | Static hosting/CDN compatible with generated `dist/` and response headers | Provider selection and production DNS remain deployment decisions. |
| CI | GitHub Actions, Node 22, PostgreSQL 16, type/lint/unit/browser/database checks | Reproducible verification; mocks do not prove provider integration. |

## Configuration boundaries

Event facts are centrally configured in `config/event.json` and mirrored by the database's singleton `event_settings` row. Time-of-day values are provisional until organiser approval. Any future configuration update must keep public configuration and database settings consistent.

## Decisions still required from the organiser

1. Confirm exact registration opening/closing, submission deadline, judging and results times. Dates and timezone are approved; exact times are not.
2. Confirm eligibility, minimum age, guardian/consent requirements, geographic restrictions and disqualification/appeal process.
3. Approve final privacy notice, terms and code of conduct after qualified legal review.
4. Confirm prize descriptions, amounts, fulfilment conditions, taxes and eligibility before publishing prize claims.
5. Confirm judges, selection process and conflict-of-interest policy before naming anyone.
6. Approve late-submission policy and whether any grace period exists.
7. Confirm sender name/address/domain and production hosting provider.
8. Confirm data-retention period, deletion process and contact for privacy requests.
9. Confirm organiser contact and incident escalation owner.

No sponsor, judge, prize value, partnership, registration count or production deployment is assumed by this record. Draft legal pages are not legal approval.

## External acceptance dependencies

- OAuth: create Google and GitHub OAuth applications, configure the Supabase callback URI and exact site redirect allowlist, then complete fresh-user, returning-user, cancellation, denied-consent, same-browser PKCE and sign-out tests.
- Supabase: use a dedicated Codefest non-production project; apply every migration in order; inspect migration history, schema, grants and RLS using separate anon, participant, moderator and admin sessions.
- Email: verify the sending domain in Resend, configure the sender, set GitHub Actions secrets/variables, and deliver test messages to controlled inboxes. Verify retries, duplicate suppression, bounces and provider rate limiting.
- Independent review: obtain a reviewer not involved in implementation for security and WCAG 2.2 AA accessibility. Record findings and retest evidence.
- Release: enforce branch rules, require independent review and all mandatory checks, rehearse deploy and hosting rollback, and document database recovery separately.
