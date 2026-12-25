# Launch runbook: registration

The event opens 2 January 2027. No Codefest database, sign-in application or hosting exists yet. Every
step here needs an account the organiser owns. Creating paid resources, running hosted migrations,
deploying and changing DNS each need the organiser's explicit approval. Prices and limits change; check them.

## 0. Decide first
- Times of day, eligibility and minimum age, data retention (docs/DECISIONS.md).
- Approval of the privacy policy, terms and code of conduct. The site marks them "Draft".
- Domain and hosting provider.

## 1. Database (Supabase)
1. Create `codefest-staging` and `codefest-production` projects. Free projects may pause when idle and
   lack automatic backups, so production is likely to need a paid plan.
2. `npx supabase link --project-ref <ref>`, then `npx supabase db push`.
3. Never run the files in `tests/` against a hosted project.

## 2. Sign-in (Supabase → Authentication)
- Site URL `https://<domain>/app.html`, and the same address in the redirect allow list. No wildcards.
- Google: an OAuth client of type "Web application" in Google Cloud, redirect URI
  `https://<ref>.supabase.co/auth/v1/callback`. Publish the consent screen.
- GitHub: an OAuth App with the same callback URL.
- **Turn off the Email provider and anonymous sign-ins.** Otherwise people can create accounts through
  the API by methods the site does not offer.
- Consider the rate limits for your expected traffic.

## 3. Website
Any static host that reads `dist/_headers` (Netlify or Cloudflare Pages). Build command `npm run build`,
output `dist`, Node 22, with `SUPABASE_URL`, `SUPABASE_ANON_KEY` (publishable key only) and `SITE_URL`.

## 4. Staging acceptance, before opening registration
Record each result with its date and the commit tested.
- [ ] Google and GitHub sign-in, on a phone and a computer
- [ ] Register, edit, withdraw, register again
- [ ] The same verified address through Google and GitHub reaches one account
- [ ] A second account cannot read the first account's profile through the REST API
- [ ] Restore a database backup into a spare project
- [ ] Redeploy the previous build (rollback rehearsal)
- [ ] Keyboard, screen-reader and low-end Android checks

## Open registration
Registration is closed until you open it. After the acceptance checks pass and the legal pages are
approved, run this in the SQL editor:
```sql
update public.event_settings set registration_open = true;
```
Set it to `false` to close registration again. On staging, open it before testing.

## 5. Release and rollback
The organiser is the only person who approves; no second reviewer is required. Protect `main` with a
ruleset: pull request required, no direct or force pushes, and the `database`, `web`, `codeql` and
`secrets` checks required. As of 25 December 2026 `main` is not protected.

After merging: back up, apply migrations, deploy that commit, smoke-test. Roll back the site by
redeploying the previous build. Do not reverse migrations: fix forward, or restore the backup.
