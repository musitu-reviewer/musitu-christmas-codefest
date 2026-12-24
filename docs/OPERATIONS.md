# Operations guide

## Environments and secrets

Never commit real credentials. Configure secrets only in the selected hosting platform or GitHub Actions environment secret store.

Required application settings:
- `SUPABASE_URL`: project URL.
- `SUPABASE_ANON_KEY`: publishable/anon key only; this value is browser-visible.
- `SITE_URL`: canonical public site URL.

Never expose `SUPABASE_SERVICE_ROLE_KEY`, email-provider API keys, database passwords or OAuth client secrets in `dist/`, frontend code, logs or repository files.

Supabase Auth requires Google and GitHub OAuth client IDs/secrets configured in the provider console and the exact production callback URL allowlisted. Email OTP requires configured SMTP/email delivery. These are external setup tasks and are not proven complete by repository tests.

## Database deployment

1. Create a dedicated non-production Supabase project.
2. Configure Auth providers and redirect allowlists.
3. Apply migrations in lexical order from `supabase/migrations/` using the Supabase CLI or reviewed SQL editor workflow.
4. Assign the initial admin role out-of-band as the database owner; never accept a role from a browser request.
5. Confirm RLS is enabled and test anon, participant, moderator and admin access.
6. Seed/verify the singleton event configuration. Confirm exact times with the organiser before opening registration.

Do not run production migrations until an authorised operator approves the change and a restorable backup is verified.

## Email outbox

Database functions enqueue messages. `node scripts/dispatch-email.mjs` claims a bounded batch using `claim_emails`, sends branded templates through Resend and records delivery outcomes with `finish_email`. `.github/workflows/email.yml` runs it every five minutes once enabled; do not run it in the browser. It requires `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`, `EMAIL_FROM` and `SITE_URL`. The service-role credential and provider key must be configured only in the server secret manager. The dispatcher uses the outbox dedupe key as the provider idempotency key and never logs recipient addresses, message payloads or credentials. Monitor queue age, attempts and permanent failures. Provider acceptance and mailbox delivery still require a configured sender domain and safe-environment delivery test.

A message that fails five times is no longer retried. After fixing the cause, requeue in the SQL editor:

```sql
update public.email_outbox set attempts = 0, next_attempt_at = now() where sent_at is null and attempts >= 5;
```

## Build and verification

- Node.js 22.18 or later.
- `npm ci`
- `npm run typecheck`
- `npm run lint`
- `npm run test:unit`
- `npm run test:db` (requires disposable PostgreSQL 16 or local PostgreSQL tooling)
- `npm run test:e2e` (requires PostgreSQL 16 and Playwright Chromium)
- `npm run build`

Use a clean disposable database for tests. Never point test scripts at production.

## Backup and recovery

- Enable managed database backups and point-in-time recovery if available on the selected plan.
- Before migrations, record the current migration version and create/verify a backup.
- Periodically restore a backup into an isolated project and verify participant, team, invitation and submission integrity.
- Keep static build artifacts reproducible from the tagged source revision and environment configuration.
- Document recovery owner, escalation contact and recovery-time objectives once approved.

## Incident response

1. Triage and preserve relevant logs without copying credentials or unnecessary personal data.
2. Disable compromised credentials at their provider and rotate affected secrets.
3. If participant data exposure is suspected, restrict affected access paths and notify the organiser immediately.
4. Preserve audit records and investigate scope.
5. Restore from a verified backup only after identifying the failure mode.
6. Record timeline, impact, remediation and follow-up tests in a tracked issue.

## Release and rollback

- Require a reviewed pull request and green CI before merging.
- Deploy only from an approved main-branch commit/tag after explicit organiser authorisation.
- Smoke-test public pages, OAuth callback, registration, team invitation, submission and email in a production-like environment.
- Roll back the hosting artifact to the last known-good build if the public app fails.
- Database rollback is not automatically safe: use forward corrective migrations unless a reviewed restore plan is approved.
- DNS changes, production migrations and deployment are outside this repository task until explicitly authorised.
