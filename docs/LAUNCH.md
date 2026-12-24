# Launch runbook

Written 24 December 2026. The event opens 2 January 2027. Nothing here has been done yet: no
Supabase project, OAuth app, email domain or host is configured. Each step needs an account
owned by the organiser and explicit authorisation. Prices and limits change; check them.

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
1. Verify a sending domain with Resend (SPF, DKIM, DMARC).
2. In GitHub → Settings → Environments → `production` (restrict it to `main`), add secrets
   `SUPABASE_SERVICE_ROLE_KEY` (a Supabase secret key) and `RESEND_API_KEY`.
3. Add repository variables `SUPABASE_URL`, `SITE_URL`, `EMAIL_FROM`, then `EMAIL_DISPATCH_ENABLED=true`.
4. `.github/workflows/email.yml` then runs every five minutes. GitHub may delay scheduled runs.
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
