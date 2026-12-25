# Launch runbook: registration release

Event: 2–12 January 2027 · Africa/Harare (UTC+2). Organiser-approved milestone times, 18+ eligibility, international participation where lawful, team limit and retention deadline are recorded in `docs/DECISIONS.md`.

## Current verified state — 25 December 2026

- Staging Supabase project `musitu-christmas-codefest-staging` is healthy in London (`eu-west-2`): `xsafidbgrjkkxwzddysc`.
- All four migrations are applied to staging: `0001_registration.sql`, `0002_rls_index_tuning.sql`, `20261225090000_age_attestation.sql`, and `20261225100000_private_rpc_wrappers.sql`.
- Staging verification: eight tracks seeded; age-attestation column present; public RPC wrappers are `SECURITY INVOKER`; privileged implementations are in the private schema; no participant records or public profiles exist; `registration_open = false`.
- Supabase security review returned no security lints. One informational unused-index finding remains (`profiles_track_id_idx`); there are no warning/critical issues recorded.
- Cloudflare Pages project `musitu-christmas-codefest` has been created. Staging deployment run #5 succeeded on commit `1646ceba5dc9d76b7bd5fcc5f3e4a2329734b14412768daafdb66d942a93fa35`. Build, upload and deploy all passed.
- Staging URL: https://staging.musitu-christmas-codefest.pages.dev
- Deployment-specific URL: https://725a5a4f.musitu-christmas-codefest.pages.dev
- The deployment workflow configures SHA-256 Git object format before checkout and deploys the `staging` Pages branch only. The Pages production branch is `main`; no production deployment was performed.
- Google and GitHub OAuth, sign-in/sign-out, account recovery, cancelled-login retry, registration/profile lifecycle and Android/accessibility/responsive checks were reported passed by the organiser on 2026-12-25; these are user-reported manual results, not independently observed by CI.
- The previous Supabase project `musitu-christmas-codefest` (`aljommjuvlpohowpmuuh`) remains untouched as the production candidate. It has only the first two migrations applied; do not treat it as staging or migrate it without a separate production approval and backup.
- Encrypted staging backup and isolated restore rehearsal passed on 2026-12-25 (GitHub Actions run #8, commit `006a25ac8af80476e7b654533d26cf381e289c6486abced2fe4c66b33754d6f6`). The archive decrypted, restored into a disposable PostgreSQL 17.12.0.012 container, and matched staging for public schema, constraints, RLS, policies and public-table row counts/content fingerprints; required tables and `registration_open = false` were verified. The disposable target and plaintext files were removed. This does not yet satisfy the separate hosted spare-Supabase-project restore check below. Rollback rehearsal and custom-domain attachment remain incomplete. OAuth and device/accessibility checks are user-reported passed.
- The privacy policy, terms and code of conduct remain drafts. Qualified Zimbabwean legal approval has not been obtained.
- Registration remains closed in staging and production. Do not open it or deploy production until all release gates are satisfied.

## 0. Decisions and approvals

- Event schedule, minimum age (18), international participation where lawful, maximum team size (4) and ordinary-record retention deadline (12 July 2027) are organiser-approved; see `docs/DECISIONS.md`.
- Qualified Zimbabwean legal review is still required for the privacy notice, terms, code of conduct, controller licensing/DPO obligations and international transfers. See `docs/LEGAL_REVIEW_BRIEF.md`.
- Intended production domain: `codefest.mftintelligence.com`; it is not attached yet.

## 1. Database and staging (Supabase)

Staging is the separate project `xsafidbgrjkkxwzddysc` in the newly connected Supabase account. Use that account for Codefest staging work. Do not modify the earlier production-candidate project during staging tests.

Staging callback URL for both OAuth providers:

```
https://xsafidbgrjkkxwzddysc.supabase.co/auth/v1/callback
```

- Verify schema, RLS policies, RPC grants, registration-closed state and age-attestation column on staging.
- Keep automated tests against disposable PostgreSQL only; never run test fixtures against either hosted project.
- After staging acceptance, legal approval and explicit production authorisation, take a backup of the production candidate, review migration drift, then apply committed migrations in order.
- The production candidate project is `aljommjuvlpohowpmuuh`; it is not the staging project.

## 2. Sign-in (Supabase → Authentication)

Use separate OAuth clients for staging and production where practical. For staging, use this callback URL:

```
https://xsafidbgrjkkxwzddysc.supabase.co/auth/v1/callback
```

- Google: create a Web application OAuth client. Set the authorised JavaScript origin to `https://staging.musitu-christmas-codefest.pages.dev` and add the callback URL above as an authorised redirect URI. Enter the client ID and secret in the staging Supabase project's Authentication → Sign In / Providers → Google.
- GitHub: create a separate OAuth App. Set its homepage to `https://staging.musitu-christmas-codefest.pages.dev` and its callback URL to the callback above. Enter its client ID and secret in the staging Supabase project's Authentication → Sign In / Providers → GitHub.
- In staging Supabase URL Configuration, set Site URL to `https://staging.musitu-christmas-codefest.pages.dev` and allow only the exact redirect `https://staging.musitu-christmas-codefest.pages.dev/app.html`. Do not use broad wildcards.
- Turn off the Email provider and anonymous sign-ins only after confirming the intended Google/GitHub-only login behaviour in staging.
- Keep client secrets in Supabase, never in the repository, browser build or chat.
- Verify same verified email across Google and GitHub resolves to the intended single account before launch.
- Configure production OAuth clients and redirect URLs separately only after the production host is finalised.

## 3. Website hosting

- Repository: `musitu-reviewer/musitu-christmas-codefest`
- Cloudflare Pages project: `musitu-christmas-codefest`
- Staging preview URL: https://staging.musitu-christmas-codefest.pages.dev
- Production branch configured on Pages: `main`; staging workflow deploys only preview branch `staging`.
- Build command: `npm run build`
- Output directory: `dist`
- Node.js: 22
- Build variables: `SUPABASE_URL`, `SUPABASE_ANON_KEY` (publishable key only), and `SITE_URL`.
- Required GitHub Actions secrets are configured: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `CODEFEST_STAGING_SUPABASE_URL`, and `CODEFEST_STAGING_SUPABASE_PUBLISHABLE_KEY`.
- The staging publishable key must never be a `service_role` or `sb_secret_` key.
- The generated `dist/_headers` file carries the security headers.
- Attach `codefest.mftintelligence.com` only after staging acceptance and legal approval. Do not change the Pages production branch or trigger a production deployment as part of staging work.

## 4. Staging acceptance — required before production release

Record each result with date, tester, environment and commit SHA.

- [ ] Google OAuth sign-in and callback complete on a phone and desktop.
- [ ] GitHub OAuth sign-in and callback complete on a phone and desktop.
- [ ] A cancelled OAuth attempt shows a safe message and can be retried.
- [ ] Same verified email through Google and GitHub reaches the intended account; no duplicate profile is created.
- [ ] Register with age attestation and current terms; reject missing/false attestation at the RPC boundary.
- [ ] Edit, withdraw and re-register; the same account recovers its existing profile.
- [ ] A second account cannot read the first account's profile through the REST API.
- [ ] Confirm sign-out clears the local session; test lost-provider-account recovery guidance.
- [ ] Confirm registration remains closed in both staging and production.
- [ ] Manual keyboard-only and screen-reader checks; 200% zoom; physical low-end Android and small-screen checks.
- [ ] Review Supabase security advisors and document intentional SECURITY DEFINER RPC implementations and their private-schema/authentication safeguards.
- [ ] Restore a staging database backup into a separate spare Supabase project and record the result. The disposable PostgreSQL-container rehearsal passed (run #8), but it does not verify hosted-project configuration, Auth/storage services or project-level settings.
- [ ] Redeploy the previous website build and record the rollback rehearsal.
- [ ] Confirm retention/deletion procedure, exceptions and deletion evidence with legal counsel before collecting participant records.

## 5. Legal and privacy release gate

- Obtain written qualified Zimbabwean legal approval of the final privacy notice, terms and code of conduct.
- Confirm controller licensing/registration, DPO appointment, processing records and cross-border transfer notification/safeguards with counsel and POTRAZ as applicable.
- Identify the final hosting provider and all data processors/regions in the privacy notice.
- Implement and test the approved retention/deletion process before opening registration.

## 6. Open registration

Registration remains closed. Only after all release gates pass and the organiser explicitly authorises opening should the production database be changed:

```sql
update public.event_settings set registration_open = true;
```

Set it to `false` immediately to close registration again. The current registration window is recorded in the database; do not silently change its dates.

## 7. Release, branch protection and rollback

- Protect `main` with a ruleset: require pull requests, prohibit direct/force pushes and require `database`, `web`, `codeql` and `secrets` checks. Main branch protection is not yet configured; configure it in GitHub settings.
- Before production deploy: verify CI, take a database backup, apply only committed migrations, deploy the tested commit, and run smoke tests.
- Roll back the website by redeploying a previously successful build to the staging preview branch and verify smoke tests. The current history has only one successful Pages deployment (run #5, commit `1646ceba5dc9d76b7bd5fcc5f3e4a2329734b14412768daafdb66d942a93fa35`); earlier attempts failed before deployment, so a genuine previous-build rollback has not yet been demonstrated. Manual staging deployments now accept an explicit `target_ref` to support a controlled rehearsal. Do not reverse migrations; fix forward or restore a verified backup.


## 8. GitHub-managed encrypted staging backups

The repository includes `.github/workflows/backup-staging-db.yml`. It can be run manually from Actions and is scheduled nightly at 02:30 UTC. It creates a PostgreSQL 17 custom-format dump of the staging database, validates that PostgreSQL can read the archive directory, encrypts the dump with age, and uploads only the encrypted archive plus a non-sensitive manifest as a 30-day GitHub Actions artifact. The plaintext dump is deleted before upload. Before connecting, the workflow validates the PostgreSQL URI scheme, TLS requirement, and exact Codefest staging project identity. It accepts either the direct staging endpoint (`db.xsafidbgrjkkxwzddysc.supabase.co`, database user `postgres`) or a Supabase pooler endpoint with the project-qualified username (`postgres.xsafidbgrjkkxwzddysc`). Any other endpoint is rejected. This workflow does not target the production-candidate project.

One-time GitHub configuration (Settings → Secrets and variables → Actions):

1. Add repository secret `CODEFEST_STAGING_DATABASE_URL` containing the staging project's PostgreSQL connection URI. Use the direct endpoint or pooler endpoint and ensure `sslmode=require` (or stronger) is present. The workflow validates the project identity before connecting. Do not use the publishable key or service-role API key.
2. Generate an age key pair in a trusted local terminal with `age-keygen`. Keep the generated private identity offline in a secure password manager or encrypted vault. Add the corresponding public recipient (the `age1...` value) as repository Actions variable `CODEFEST_BACKUP_AGE_RECIPIENT`.
3. Do not put the private age identity, database password or connection URI in the repository, workflow logs, issue comments or chat.

The workflow skips safely if either required setting is missing. A successful encrypted backup and its checksum/manifest do not by themselves prove a restore. The restore rehearsal remains an explicit release gate and must use a separate disposable Supabase project, never the production candidate. GitHub Actions artifacts are encrypted before upload; access to repository Actions artifacts should still be restricted to trusted maintainers.
