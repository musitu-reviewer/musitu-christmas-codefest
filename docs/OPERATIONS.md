# Operations guide

## Environments and secrets

Never commit real credentials. Configure secrets only in the selected hosting platform or GitHub Actions environment secret store.

Required application settings:
- `SUPABASE_URL`: project URL.
- `SUPABASE_ANON_KEY`: publishable/anon key only; browser-visible.
- `SITE_URL`: canonical public site URL.

Email worker requires GitHub Actions secret `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`, and repository variable `EMAIL_FROM`. Never expose the service-role key, Resend key, database passwords or OAuth client secrets in `dist/`, frontend code, logs or repository files.

## OAuth provider setup and acceptance

In Supabase Auth, enable Google and GitHub and enter each provider's client ID and secret. Configure the provider's authorised callback to the exact Supabase Auth callback URI shown in the Supabase dashboard (normally `https://<project-ref>.supabase.co/auth/v1/callback`). Add the exact public site origin/path to Supabase's redirect URL allowlist. Do not guess the callback host or deploy URL.

For each provider, record dated evidence for:
1. New-user consent and account creation.
2. Returning-user login to the same account.
3. Denied consent and user cancellation.
4. Callback opened in the same browser context and PKCE completion.
5. Session refresh, sign-out and re-login.
6. Redirect allowlist rejection for an unapproved URL.

Do not mark provider acceptance complete based on mocked tests or a provider button rendering.

## Database verification

1. Use a dedicated non-production Codefest Supabase project, not another product's project.
2. Configure Auth redirect settings and provider apps.
3. Apply `supabase/migrations/` in lexical order using the Supabase CLI or reviewed migration workflow.
4. Compare Supabase migration history with committed migration filenames.
5. Inspect schema, functions, grants, RLS policies and indexes.
6. Test anon, participant, moderator and admin access using distinct accounts; include cross-user/team access denial tests.
7. Assign the initial admin role out-of-band as database owner; never accept a role from a browser request.
8. Verify event settings against organiser-approved dates and exact times.

Do not run production migrations until an authorised operator approves the change and a restorable backup is verified.

## Email outbox and scheduled worker

Database functions enqueue messages. `node scripts/dispatch-email.mjs` claims a bounded batch using `claim_emails`, sends templates through Resend and records delivery outcomes with `finish_email`. The scheduled GitHub Actions workflow runs every five minutes and can also be started manually. It uses the secrets and variable listed above. The worker is server-side only, serialised to prevent overlapping batches, and does not log recipient addresses, payloads or credentials.

Before enabling production use:
- Verify the sender domain in Resend and configure SPF, DKIM and DMARC.
- Set the GitHub Actions secrets and `EMAIL_FROM` variable.
- Run a manual workflow dispatch against a non-production project and controlled inboxes.
- Verify success, provider rejection, retry/backoff, duplicate suppression, and queue-age monitoring.
- Confirm sender reputation, bounce/complaint handling and support mailbox monitoring.

The presence of the workflow does not prove that secrets, domain verification or delivery are configured.

## Build and verification

- Node.js 22.18 or later.
- `npm install`
- `npm run typecheck`
- `npm run lint`
- `npm run test:unit`
- `npm run test:db` (requires disposable PostgreSQL 16 or local PostgreSQL tooling)
- `npm run test:e2e` (requires PostgreSQL 16 and Playwright Chromium)
- `npm run build`

Use a clean disposable database for tests. Never point test scripts at production.

## Security and accessibility acceptance

- Run dependency and secret scans on every PR; run CodeQL and database security checks before release.
- Obtain an independent security review covering auth/session handling, RLS, privilege boundaries, invitation abuse, rate limits, secrets, logging, supply chain and incident response.
- Obtain an independent WCAG 2.2 AA review with keyboard-only, screen-reader, zoom/reflow, focus, contrast, form-error and reduced-motion checks.
- Track findings with severity, owner, remediation commit and retest evidence. Automated checks do not replace independent review.

## Branch protection and release

The intended `main` rules are: require pull requests; require at least one independent approval; dismiss stale approvals; require CODEOWNERS review for sensitive paths; require all CI jobs; require conversation resolution; require linear history; block force pushes and branch deletion; restrict direct pushes; require signed commits if signing is operationally available. Do not enable a rule that makes the repository impossible to maintain without first verifying the required reviewers and check names.

Current repository connection cannot read or administer branch-protection settings. A repository administrator must configure and verify these rules in GitHub Settings → Rules → Rulesets (or Branch protection rules) and provide a settings screenshot/API evidence.

Release sequence:
1. Confirm all organiser/legal decisions and policy approvals.
2. Confirm provider OAuth, Supabase migration, email and independent review evidence.
3. Merge reviewed PRs only after required checks and independent approval.
4. Tag an immutable release commit; record artifact digest and environment version.
5. Deploy to staging, run smoke and accessibility tests, then obtain explicit production authorisation.
6. Deploy production and monitor authentication, registrations, submissions, email queue and errors.
7. Roll back the static hosting artifact to the last known-good digest if required. Database rollback is not automatically safe: use forward corrective migrations unless a separately reviewed restore plan is approved.

## Backup, incident response and recovery

- Enable managed backups and point-in-time recovery if available on the selected plan.
- Before migrations, record current migration version and create/verify a backup.
- Restore a backup into an isolated project periodically and verify participant, team, invitation and submission integrity.
- Triage incidents while preserving logs without copying credentials or unnecessary personal data.
- Disable compromised credentials at their provider and rotate affected secrets.
- Restrict affected access paths and notify the organiser immediately if participant data exposure is suspected.
- Restore only after identifying the failure mode; record timeline, impact, remediation and follow-up tests.

DNS changes, production migrations and deployment remain gated on explicit authorisation.
