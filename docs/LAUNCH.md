# Launch runbook

Written 24 December 2026. The event opens 2 January 2027. No Codefest Supabase project,
OAuth application or hosting environment is configured. The connected Resend account already has
the `mftintelligence.com` sending domain verified and sending enabled, but no Codefest-specific
sender or API key has been configured. The connected GitHub integration cannot inspect or set
production environment secrets, so verify them directly in repository settings. Each remaining step needs an
account owned by the organiser and explicit authorisation. Prices and limits change; check them.

## 0. Decide first
- Exact times of day, eligibility and minimum age, late policy, data retention (docs/DECISIONS.md).
- Approval of the privacy policy, terms and code of conduct. They are marked "Draft" on the site.
- Domain name, for example `codefest.<your domain>`.

## 1. Paid plans needed for the stated targets (2,000 registrations)
| Service | Why the free plan is not enough |
|---|---|
| Supabase | Free projects pause after a week of low activity and have no automatic backups. Pro has daily backups. |
| Email (Resend) | The free plan sends 100 emails a day. Registration, sign-in links and announcements would exceed it. |

## 2. Database (Supabase)
1. Create two projects: `codefest-staging` and `codefest-production`.
2. `npx supabase link --project-ref <ref>` then `npx supabase db push` (applies `supabase/migrations/` in order).
3. Sign in once on the site, then make yourself administrator in the SQL editor:
   ```sql
   insert into public.user_roles (user_id, role)
   select id, 'admin' from auth.users where email = '<your address>';
   ```
4. Do not run the files in `tests/` against a hosted project.

## 3. Sign-in (Supabase → Authentication)
- URL configuration: Site URL `https://<domain>/app.html`; add `https://<domain>/app.html` and
  `https://<domain>/admin.html` to the redirect allow list. No wildcards.
- Google: create an OAuth client (type "Web application") in Google Cloud. Redirect URI
  `https://<ref>.supabase.co/auth/v1/callback`. Publish the consent screen.
- GitHub: Settings → Developer settings → OAuth Apps. Same callback URL.
- Email: enable one-time links. **Set up custom SMTP** (the built-in sender allows only a couple of
  messages an hour and only to your own team), then raise the email rate limit under
  Authentication → Rate Limits well above the default of 30 an hour.
- Consider CAPTCHA protection. It needs a small code change and is not implemented.

## 4. Event email
1. Use the already-verified Resend domain `mftintelligence.com`. Confirm the approved sender
   address (for example, a dedicated `events@` address) and reply-to mailbox with the organiser.
2. Create a dedicated **sending-access** API key restricted to that domain; do not reuse an
   unrelated full-access key. Add it as `RESEND_API_KEY` in the GitHub `production` environment.
3. In GitHub → Settings → Environments → `production` (restrict it to `main`), add
   `SUPABASE_SERVICE_ROLE_KEY` (a Supabase secret key). Add repository variables
   `SUPABASE_URL`, `SITE_URL`, `EMAIL_FROM`, then `EMAIL_DISPATCH_ENABLED=true`.
4. Resend currently reports limits of 100 emails/day and 3,000/month (checked 24 December 2026).
   Confirm whether that capacity is sufficient for registration peaks, sign-in links, invitations
   and reminders before enabling dispatch; request a higher limit or suitable plan if needed.
5. `.github/workflows/email.yml` then runs every five minutes. GitHub may delay scheduled runs.
   It queues deadline reminders in the final 24 hours, and a run fails if any message fails.

## 5. Website
Any static host that reads `dist/_headers` (Netlify or Cloudflare Pages). Build command
`npm run build`, output `dist`, Node 22, with `SUPABASE_URL`, `SUPABASE_ANON_KEY` (publishable key
only) and `SITE_URL`. Without the two Supabase values the site says registration is not open.

## 6. Staging acceptance, before opening registration
Record the result of each with the date:
- [ ] Google, GitHub and email-link sign-in, on a phone and a computer
- [ ] Register; duplicate sign-in with the same address reaches the same account
- [ ] Invite, accept, and a fifth member refused
- [ ] Save and submit (move the staging dates first), then confirm the deadline refuses changes
- [ ] All six email types arrive and are not marked as spam
- [ ] A second account cannot see the first account's data; `admin.html` refuses it
- [ ] Restore a database backup into a spare project
- [ ] Redeploy the previous build (rollback rehearsal)
- [ ] Screen-reader pass and a real low-end Android phone

## 7. Release and rollback
Merge the reviewed pull requests, apply migrations to production after a backup, deploy that
commit, smoke-test. To roll back the site, redeploy the previous build in the host. Migrations are
not reversed: fix forward with a new migration, or restore the backup if data is damaged.


## 8. Repository protections and independent acceptance

Before merging into `main`, a repository administrator must configure and verify a GitHub ruleset for the default branch. Do not treat this checklist as evidence that protection is already enabled.

- Require pull requests; prohibit direct pushes, force pushes and branch deletion.
- Require at least one approval from a reviewer other than the author; dismiss stale approvals after new commits.
- Require the `database`, `web`, `codeql` and `secrets` checks to pass, and require conversation resolution.
- Require signed commits if signing is configured and can be maintained without blocking emergency recovery.
- Apply the ruleset to `main`; document any bypass actors and keep the bypass list minimal.
- Verify the ruleset in GitHub Settings → Rules → Rulesets and test that a direct push to `main` is rejected.

As of this run, the connected GitHub integration cannot administer or verify repository rulesets. A repository administrator must provide confirmation. Do not claim branch protection is active until that evidence exists.

The PR sequence is stacked: merge #5, then #6, then #7, then #9. Retarget the next PR only after its base has merged and re-run all required checks. Do not merge #9 directly into `main` while its declared base remains `feat/operations-docs-email`.

### Independent review record

- Automated CI on PR #9 completed successfully: PostgreSQL migration/database tests, browser tests, axe WCAG A/AA checks, type checking, lint, build, CodeQL and secret scanning.
- The separate implementation review recorded in PR #9 reports six database/security findings fixed with regression tests. This is not a substitute for an independent human penetration test or external security sign-off.
- axe automated checks passed for the nine public/dashboard/admin pages. Screen-reader testing, keyboard testing beyond the skip-link check, and real-device testing remain release gates.
- Record reviewer identity, date, scope, findings, remediation commits and retest evidence before marking the independent reviews complete.

Production deployment, DNS changes and hosted migrations remain blocked until the organiser explicitly authorises the specific environment and release commit.
