# Launch runbook: registration release

Event: 2–12 January 2027 · Africa/Harare (UTC+2). The organiser-approved milestone times, 18+ eligibility, international participation rule, team limit and retention deadline are recorded in `docs/DECISIONS.md`.

## Current verified state — 25 December 2026

- Supabase project `musitu-christmas-codefest` exists and is healthy in London (`eu-west-2`): `aljommjuvlpohowpmuuh`.
- Migrations `0001_registration` and `0002_rls_index_tuning` are applied to that project. The profiles table is empty and `registration_open = false`.
- The age-attestation migration `20261225090000_age_attestation.sql` is in PR #18; it is not yet applied to the hosted project.
- Google and GitHub OAuth provider credentials/settings are not configured or tested.
- No staging branch, website host, Pages project or custom domain attachment has been created. A gated Cloudflare Pages preview workflow is in PR #18; it skips deployment until its four repository secrets are configured.
- The privacy policy, terms and code of conduct remain drafts. No qualified legal approval has been obtained.
- Keep registration closed. Do not apply the age migration to the live project or open registration until the staging, legal and release gates below are met.

## 0. Decisions and approvals

- Event schedule, minimum age (18), international participation where lawful, maximum team size (4) and ordinary-record retention deadline (12 July 2027) are organiser-approved; see `docs/DECISIONS.md`.
- Qualified Zimbabwean legal review is still required for the privacy notice, terms, code of conduct, controller licensing/DPO obligations and international transfers. See `docs/LEGAL_REVIEW_BRIEF.md`.
- Hosting and custom-domain attachment must be confirmed before production deployment. The intended domain is `codefest.mftintelligence.com`; it is not connected yet.

## 1. Database and staging (Supabase)

The existing London project is the production candidate; do not create a duplicate production project.

1. Create a temporary development branch for staging only after the organiser approves the quoted compute cost of US$0.01344/hour. Supabase branches start without copying production participant data. Delete the branch after acceptance to stop hourly charges.
2. Apply all committed migrations to staging, including `20261225090000_age_attestation.sql` after PR #18 is merged.
3. Verify the schema, RLS policies, RPC grants, registration-closed state and age-attestation column on staging.
4. Keep tests in `tests/` against disposable PostgreSQL only; never run test fixtures against the hosted production project.
5. After staging acceptance and production approval, apply the committed migrations to the existing production candidate project. Take a backup first.

## 2. Sign-in (Supabase → Authentication)

Project callback URL for both providers:

```
https://aljommjuvlpohowpmuuh.supabase.co/auth/v1/callback
```

- Google: create a Web application OAuth client. Set the authorised JavaScript origin to the staging website origin and add the callback URL above as an authorised redirect URI. Enter the client ID and secret in Supabase Authentication → Sign In / Providers → Google.
- GitHub: create an OAuth App. Set its homepage to the staging website and its callback URL to the callback above. Enter its client ID and secret in Supabase Authentication → Sign In / Providers → GitHub.
- In Supabase URL Configuration, set the exact staging Site URL and allow only the exact staging `/app.html` redirect. Add the production URL separately after production hosting is configured. Do not use broad wildcards.
- Turn off the Email provider and anonymous sign-ins; the app only offers Google and GitHub.
- Use separate OAuth clients for staging and production where practical. Keep client secrets in Supabase, never in the repository or browser build.
- Verify same verified email across Google and GitHub resolves to the intended single account before launch.

## 3. Website hosting

The intended host remains Cloudflare Pages. PR #18 adds a gated staging-only workflow; it never deploys the production branch. It creates the Pages project if needed and deploys the `staging` preview branch.

- Repository: `musitu-reviewer/musitu-christmas-codefest`
- Pages project: `musitu-christmas-codefest`
- Preview URL: `https://staging.musitu-christmas-codefest.pages.dev`
- Production branch: `main` (the workflow deploys only the `staging` preview branch)
- Build command: `npm run build`
- Output directory: `dist`
- Node.js: 22
- Build variables: `SUPABASE_URL`, `SUPABASE_ANON_KEY` (publishable key only), and `SITE_URL`.
- Before the workflow can deploy, add repository Actions secrets: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `CODEFEST_STAGING_SUPABASE_URL`, and `CODEFEST_STAGING_SUPABASE_PUBLISHABLE_KEY`. Scope the Cloudflare token to Pages edit for this account; never use a global API key. The workflow skips deployment if any are missing.
- `CODEFEST_STAGING_SUPABASE_PUBLISHABLE_KEY` must be a publishable/anon key, never a `service_role` or `sb_secret_` key.
- The generated `dist/_headers` file is served by Cloudflare Pages and carries the security headers.
- Add the preview origin and exact `/app.html` redirect to Supabase Auth URL Configuration and to the Google/GitHub app settings before testing OAuth.
- Attach `codefest.mftintelligence.com` only after staging acceptance and legal approval.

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
- [ ] Confirm registration remains closed on production.
- [ ] Manual keyboard-only and screen-reader checks; 200% zoom; physical low-end Android and small-screen checks.
- [ ] Review Supabase security advisors and document the intentional SECURITY DEFINER RPC warnings with independent reviewer sign-off.
- [ ] Restore a staging database backup into a spare project and record the result.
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

- Protect `main` with a ruleset: require pull requests, prohibit direct/force pushes and require `database`, `web`, `codeql` and `secrets` checks. As of 25 December 2026, main is not protected; configure this in GitHub settings.
- Before production deploy: verify CI, take a database backup, apply only committed migrations, deploy the tested commit, and run smoke tests.
- Roll back the website by redeploying the previous build. Do not reverse migrations; fix forward or restore a verified backup.
