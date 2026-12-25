# Minor participation release checklist

**Scope:** staging implementation and internal owner review. This checklist does not open registration or authorise production.

| Control | Required evidence | Current status |
|---|---|---|
| Eligibility policy | 18+ independent; 13–17 verified guardian consent + assent; under-13 blocked | Implemented in branch; fresh CI and staging verification pending |
| Document versions | Consent, privacy notice and assent versions stored with timestamp | Implementation in progress |
| Guardian contact | Single-use expiring token; hash stored; token replay blocked | Implementation in progress |
| Guardianship review | Human review workflow implemented; independent reviewer appointment/role assignment and staging test pending |
| Guardian withdrawal | Guardian withdrawal token flow and eligibility revocation implemented; staging verification pending |
| Optional publicity | Guardian-only optional publicity choices, default false; guardian-side change/withdrawal flow still requires acceptance |
| Private records | RLS enabled/forced; 24 local DB scenarios cover private-table denial and server-only RPC grants; hosted RLS pending |
| Server-side rules | Server-side age, guardian affirmation/review and assent checks implemented; CI/staging verification pending |
| Teams | Every minor checked individually at admission/change | Central eligibility helper implemented; team feature not yet present |
| Safeguarding | Lead/deputy assigned, adult communications supervised, reporting channel monitored | Role assignment and training outstanding |
| Prize handling | Guardian-visible verification, delivery and records | Procedure documented; prize design/actual prizes unconfirmed |
| Incident response | Restricted register, immediate escalation, DP3/notification procedure | Procedure documented; live drill outstanding |
| DPIA | Child-data risks, controls, residual risks and review date recorded | Internal DPIA and regulatory assessment drafted for owner decision; legal/statutory actions remain open |
| Processor inventory | Supabase, Cloudflare, OAuth providers, email service, regions/contracts | Owner verification outstanding |
| Zimbabwe regulatory assessment | Controller licence, DPO, processing/transfer notices, breach reporting | Regulatory assessment documented; controller/licence, DPO/DP2, processing/transfer notices and processor terms remain owner decisions/evidence |
| Retention | Deletion/anonymisation by 12 July 2027 or documented narrow exception | Retention policy retained; automated deletion job and restore evidence not yet verified |
| Staging backup | Encrypted archive, checksum and isolated restore rehearsal | Previously verified; refresh before any future schema change |
| RLS testing | anon, participant A/B, service_role and privileged admin test | Local automated DB tests now include 24 guardian scenarios; hosted direct RLS tests pending |
| UI/accessibility | Android, keyboard, screen reader, zoom, mobile and OAuth regression | Earlier physical-device acceptance reported passed; regression after guardian changes and screen-reader/zoom retest outstanding |
| Auth hardening | Supabase leaked-password protection enabled | Current security advisor reports this disabled; enable before release |
| Registration remains closed | DB value and app behaviour confirm false | Must remain false throughout |

## Current implementation and acceptance status (25 December 2026)

The feature branch now contains the participant age-routing UI, guardian-only affirmative consent page, one-time contact and withdrawal links, optional guardian publicity choices, server-only reviewer queue/actions, server-side conflict-of-interest enforcement, private consent/eligibility tables, and versioned consent records. A 24-scenario database test suite covers guardian consent, assent, withdrawal, publicity, token expiry/replay, eligibility and access restrictions. One recent CI run completed the database job successfully; the latest branch still requires a fresh full CI pass after the newest changes.

The guardian Edge Function source is not deployed. Resend sender domain `mftintelligence.com` is verified and sending-enabled, but the staging `RESEND_API_KEY`, `GUARDIAN_FROM_EMAIL` and `SITE_URL` Edge Function settings have not been configured. The hosted guardian migration has not been applied. Direct hosted RLS, deployed email/token flow, browser regression and the full staging acceptance matrix are therefore not passed. No real child or guardian data has been used.

The internal DPIA and Zimbabwe regulatory assessment are prepared for the owner's decision. They do not assert legal compliance or that POTRAZ filings have been made. No external legal reviewer is a release prerequisite. Safeguarding Lead, deputy and DPO appointments are not recorded until actual appointees are confirmed.

## Hard staging boundaries

- Only `musitu-reviewer/musitu-christmas-codefest` and Supabase ref `xsafidbgrjkkxwzddysc` are in scope.
- Do not modify production candidate `aljommjuvlpohowpmuuh), production authentication, production website or production secrets.
- No actual guardian or child records. Use synthetic test identities only.
- `registration_open = false` at every stage.
- Merge only after CI, tests, branch review and staging-only deployment targets are verified. Otherwise retain a review-ready pull request.
