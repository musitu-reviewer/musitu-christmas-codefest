# Launch runbook: registration release

Event: 2–12 January 2027 · Africa/Harare (UTC+2).

## Current verified state — 25 December 2026

- Staging Supabase project `musitu-christmas-codefest-staging` is healthy in London (`eu-west-2`): `xsafidbgrjkkxwzddysc`.
- The existing staging baseline has four committed migrations applied: `0001_registration.sql`, `0002_rls_index_tuning.sql`, `20261225090000_age_attestation.sql`, and `20261225100000_private_rpc_wrappers.sql`.
- Baseline staging schema/security checks show eight tracks, no participant profiles, and `registration_open = false`. The existing RLS policies restrict profile reads to the signed-in owner; privileged functions live in the private schema.
- A dated encrypted staging database artifact exists (GitHub Actions backup run #6, id `51780197640`). The encrypted archive has a published SHA-256 artifact digest and 30-day retention. Isolated restore rehearsal run #8 (id `51808374586`) succeeded against disposable PostgreSQL 17.12.0.012 and matched public application schema, constraints, RLS, policy and public-table data fingerprints; registration remained closed. This proves the baseline encrypted backup can be decrypted and restored to a disposable PostgreSQL target; it does not verify hosted spare-project, Auth, Storage, Edge Function or project-level configuration restore.
- Staging website: https://staging.musitu-christmas-codefest.pages.dev. Prior successful deployment preview: https://725a5a4f.musitu-christmas-codefest.pages.dev.
- The deployment workflow's explicit `wrangler pages deploy` target is the Pages `staging` branch. The Pages production branch is `main`; do not merge/deploy until any Git-connected production deployment behaviour has been verified independently.
- The previous project `musitu-christmas-codefest` (`aljommjuvlpohowpmuuh`) is the production candidate and is strictly out of scope.
- The existing public site, legal-page drafts, OAuth and physical-device checks have prior organiser-reported status in this repo. Do not treat those reports as fresh evidence for this implementation; rerun relevant regression tests on the staging candidate.
- The prior age policy was 18+ only. The owner approved an updated policy on 25 December 2026: adults 18+ may register independently; ages 13–17 require individual verified guardian consent plus participant assent; under-13s are excluded from the ordinary OAuth route. This implementation supersedes contradictory old wording.
- Registration remains closed. Do not open it, collect real guardian/participant records or deploy production.

## 1. Approved decisions

See [DECISIONS.md](DECISIONS.md), [ELIGIBILITY_POLICY.md](ELIGIBILITY_POLICY.md) and the approved guardian/safeguarding document set. The user/owner is the final release authority. External legal review is not made a mandatory engineering gate, but outstanding statutory questions must be reported for internal owner assessment.

## 2. Staging Supabase boundary

Only use staging ref `xsafidbgrjkkxwzddysc` in the connected Supabase account. Verify project identity before every migration or database mutation. Do not modify production candidate `aljommjuvlpohowpmuuh`, its authentication providers, database, secrets or hosting.

Before a schema migration, confirm a fresh encrypted backup and a successful isolated restore. Do not run disposable integration fixtures against any hosted project. Keep `registration_open = false`.

## 3. Guardian data model and authority

Guardian, child DOB, token and review records belong in the restricted private schema only. Every new table must have RLS enabled and forced, and ordinary roles must have no direct table privileges. Public PostgREST wrappers must be SECURITY INVOKER, explicitly granted, and delegate privileged operations to private functions with fixed `search_path`.

A contact email token proves mailbox control only. A human reviewer must independently verify guardianship before consent becomes verified. A participant must sign in with the matching participant email and record their own assent. A guardian withdrawal must suspend eligibility in the same database transaction.

## 4. Website and OAuth

Use separate Google/GitHub OAuth clients for staging and production. This change must not edit provider secrets. A child under 13 must be blocked before ordinary OAuth; a 13–17-year-old must not initiate participant OAuth or receive approved status until guardian verification is complete. Adult and minor ages must be recomputed on the server using the Africa/Harare registration date. Do not expose DOB or guardian details to the browser dashboard.

## 5. Staging website

- Repository: `musitu-reviewer/musitu-christmas-codefest`
- Cloudflare Pages project: `musitu-christmas-codefest`
- Staging URL: https://staging.musitu-christmas-codefest.pages.dev
- Build: `npm run build`; output: `dist`; Node.js 22.
- The existing GitHub staging workflow uses staging-only Supabase URL/publishable-key secrets and deploys via Wrangler to Pages branch `staging`.
- Do not assume that a merge to `main` cannot trigger another Cloudflare Git integration. Verify Pages' Git integration and production build behaviour before any merge/deployment. No production deployment is authorised.

## 6. Safeguarding and privacy

Assign a named Safeguarding Lead and deputy before real minors are admitted. Train all organisers, judges and mentors. Use official event channels, guardian-visible contact, supervised meetings and restricted incident reporting. Prize administration for minors must include guardian visibility and must not be tied to publicity consent.

See [Children's DPIA](CHILDREN_DATA_PROTECTION_IMPACT_ASSESSMENT.md), [Safeguarding Policy](SAFEGUARDING_POLICY.md) and [Incident Response](INCIDENT_RESPONSE.md). Internal review must cover controller licensing, DPO, processing and international-transfer notifications, data processor agreements, retention and security-breach reporting under applicable Zimbabwe law. No legal-compliance claim is made.

## 7. Registration remains closed

The database control is `public.event_settings.registration_open = false`. Do not change it in this work. There is no implied permission to open registration or publish the event as open.

## 8. Recovery

Preserve the encrypted archive and its manifest. Keep restore rehearsals isolated. Website rollback must use a verified previous successful staging build and the Pages `staging` branch only; do not reverse database migrations. Fix forward or restore a verified staging backup into an isolated target after assessing the cause.
