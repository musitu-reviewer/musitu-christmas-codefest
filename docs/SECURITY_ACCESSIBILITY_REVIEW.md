# Security and accessibility release assessment

Assessment snapshot: 25 December 2026  
Repository: `musitu-reviewer/musitu-christmas-codefest`  
Staging Supabase: `musitu-christmas-codefest-staging` (`xsafidbgrjkkxwzddysc`)  
Scope: staging-only adult/minor registration, guardian consent and safeguarding controls.

## Status and boundaries

This is an organiser-facing engineering assessment based on source review, automated CI and the connected staging project. It is not an independent penetration test, legal opinion or manual assistive-technology certification. Registration remains closed. No real participant or guardian data has been collected in staging. Production is out of scope.

## Controls observed in the current branch

- Google and GitHub OAuth use the maintained PKCE flow. Earlier physical-device acceptance was reported passed for sign-in, registration/profile editing, accessibility, small-screen/zoom behaviour and session persistence. Regression after the guardian-flow changes remains outstanding.
- The browser receives only the Supabase URL and publishable key. The build rejects a Supabase secret/service-role key.
- Public tables retain RLS; guardian and DOB records are in the non-exposed `private` schema with RLS enabled and forced. Table grants are revoked from anon, authenticated and service_role; service-role operations are exposed only through narrowly scoped security-definer RPCs.
- Guardian requests are initiated by an authenticated participant, but the participant cannot provide guardian consent. The guardian must open a single-use, expiring email link and personally affirm authority, participation consent and acknowledgement of the children's privacy notice.
- Optional photo, video and marketing permissions are guardian-selected, separate from participation and false by default.
- A reviewer role is read from trusted `app_metadata`; the Edge Function independently validates the JWT and role. The database rejects reviewer/guardian conflicts and records a human verification method, reviewer and audit event.
- Guardian withdrawal uses a separate single-use link and atomically suspends linked participant eligibility.
- Registration derives age in the server-side RPC using the Africa/Harare date. Ages 18+ register independently; ages 13–17 require verified guardian consent and participant assent; under-13 registration is rejected.
- The dashboard omits date of birth and guardian details. Tokens are stored as SHA-256 hashes and are purpose-bound, expiring and single-use.
- Public pages use a restrictive Content Security Policy. Cloudflare Pages must serve the built `_headers` file before release.

## Automated evidence

The CI workflow runs dependency audit, TypeScript type checking, ESLint, unit tests, PostgreSQL integration tests, Playwright browser tests, axe WCAG 2.1/2.2 A/AA checks, CodeQL and Gitleaks.

On the latest database-complete CI run available at this assessment, the database suite passed, including 24 guardian-specific scenarios for consent, assent, withdrawal, publicity, token expiry/replay, eligibility and access grants. The same run's web typecheck, lint, unit tests, CodeQL and secret scan passed; browser end-to-end tests were still running and the build step had not yet completed. A newer guardian-interface browser test commit is awaiting its own CI result. Do not describe the complete CI pipeline as green until a single current-head run passes all jobs.

Automated tests do not replace direct hosted staging RLS checks, real email/token delivery tests, reviewer-role authorization tests, physical-device regression or a manual screen-reader session.

## Current staging evidence

- Supabase project status: healthy; region: London (`eu-west-2`).
- Applied migrations: four baseline migrations only. The minor/guardian migration is not applied.
- Deployed Edge Functions: none.
- `registration_open = false`; profile count = 0.
- Current Supabase security advisor warning: leaked-password protection is disabled. Enable it in Supabase Auth settings before any release.
- Resend reports `mftintelligence.com` as verified with sending enabled. This does not by itself prove the guardian sender address or Edge Function credentials are configured.
- Required guardian Edge Function settings are `RESEND_API_KEY`, `GUARDIAN_FROM_EMAIL` and `SITE_URL`. Use a sending-only Resend key restricted to `mftintelligence.com`, sender `support@mftintelligence.com`, and staging origin `https://staging.musitu-christmas-codefest.pages.dev`. Never put the Resend key in browser code, source control or chat.
- The function must be deployed with platform JWT verification disabled because guardian links use one-time tokens; the handler itself validates participant/reviewer JWTs for authenticated actions. This is explicitly configured in `supabase/config.toml`. Do not deploy until the required secrets are securely set and verified.

## Open release risks

1. Required Edge Function secrets have not been securely verified as configured; the guardian function is not deployed.
2. The hosted guardian migration has not been applied; direct hosted RLS and RPC permission checks therefore remain pending.
3. The restricted reviewer role must be assigned to an actual, conflict-free appointee through trusted `app_metadata`; no reviewer appointment is assumed.
4. The Safeguarding Lead and deputy appointments/training are not confirmed.
5. The DPO appointment and POTRAZ DP2 notification are not evidenced. The controller identity/licence, processing notifications, international-transfer notifications, processor agreements and transfer assessment remain owner decisions/evidence under the internal DPIA and legal brief. External legal review is not a release prerequisite.
6. The current Supabase advisor reports leaked-password protection disabled.
7. The retention deadline of 12 July 2027 is a policy target; an automated deletion/anonymisation job and exception process are not yet evidenced.
8. A fresh encrypted backup and hosted restore/rollback rehearsal after the new schema are still required before release.
9. Manual screen-reader and post-change physical-device regression remain outstanding. Earlier Android and zoom acceptance results do not prove the new guardian flow.
10. Prize design, guardian-visible prize administration, incident drill and actual safeguarding role coverage remain open.
11. Team creation/submission features are not part of this registration implementation; the central eligibility helper exists but team admission integration remains to be tested when those features are built.
12. Main-branch protections and required-check rules remain a separate release-control task.

## Release decision

**Not approved for opening registration.** Keep `registration_open = false`. Do not apply the hosted guardian migration or deploy the Edge Function until current-head CI passes, the required secrets are securely configured, and the guardian flow is ready for staging acceptance. After deployment, run direct hosted RLS and end-to-end tests with synthetic identities only, then complete accessibility/device regression and the owner's internal legal/regulatory decisions. No production deployment or legal compliance certification is authorised by this assessment.
