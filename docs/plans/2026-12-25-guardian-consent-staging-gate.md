# Guardian Consent Staging Gate Implementation Plan

> **For agentic workers:** Use the host's available task-by-task implementation workflow. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Allow guardian-consent requests to be tested on the exact staging project while keeping participant registration closed and production protected.

**Architecture:** Add a default-off database setting that independently opens only the guardian-request RPC, and enforce a second staging-only gate in the existing guardian-consent Edge Function before it invokes that RPC. Update the participant dashboard to expose the guardian-request route without exposing adult registration while the normal registration window is closed.

**Tech Stack:** PostgreSQL/Supabase migrations and RPCs, Supabase Edge Functions (Deno/TypeScript), browser TypeScript, Node.js test runner, existing Playwright end-to-end harness.

## Global Constraints

- Work only on `musitu-reviewer/musitu-christmas-codefest`, branch `feat/minor-guardian-safeguarding-20261225`, and the staging Supabase project `xsafidbgrjkkxwzddysc`.
- Production is strictly out of scope. Do not deploy, migrate, change settings, or configure secrets in production.
- Keep `registration_open=false` throughout staging-only testing. Do not use the guardian-request switch to permit adult or minor registration.
- Add `guardian_consent_requests_open BOOLEAN NOT NULL DEFAULT FALSE`; preserve existing registration timestamps and `registration_open`.
- The closed-registration request path requires the exact staging project reference and `GUARDIAN_CONSENT_STAGING_TEST_ENABLED=true` in that staging Edge Function environment. Never put secret values in source, browser code, logs, or responses.
- Existing guardian verification, one-time token, expiry, rate-limit, independent human review, reviewer conflict, participant assent, withdrawal, RLS, RPC grants, privacy, and audit controls must remain effective.
- Under-13 participants remain excluded. Publicity permissions remain separate, optional, and off by default.
- Use synthetic test accounts and data only. No real children's personal data.
- Use TDD: record the focused failing test before implementation, then record the focused passing test after implementation. Do not claim a red-green cycle unless both results were observed.
- Do not enable the staging setting or staging secret until code review and automated tests pass. After staging verification, disable both.
- Internal decisions and approvals remain with the user; no external legal review or external approval is a prerequisite.

---

### Task 1: Add the independent database guardian-request switch

**Files:**
- Create: `supabase/migrations/20261225190000_guardian_consent_staging_gate.sql`
- Modify: `tests/db/guardian-consent.test.mjs`
- Reference: `supabase/migrations/20261225120000_minor_guardian_consent.sql` (`private.guardian_consent_start`, `private.register`, `private.get_my_dashboard`)

**Interfaces:**
- Adds `public.event_settings.guardian_consent_requests_open BOOLEAN NOT NULL DEFAULT FALSE`.
- Preserves the existing `public.guardian_consent_start(...)` signature and its service-role-only execution grant.
- `private.guardian_consent_start(...)` accepts a request when the normal registration window is open **or** the independent guardian-request setting is true.
- `private.register(...)` continues to require `registration_open=true` and the configured registration time window; it must not read the new switch as an alternate registration permission.
- `private.get_my_dashboard()` already returns the event settings row as JSON; confirm the new setting is present without adding private safeguarding data.

- [ ] **Step 1: Add focused failing database tests**

In `tests/db/guardian-consent.test.mjs`, add sequential tests that restore the event settings in a `finally` block:

1. Assert the new setting is false by default.
2. Set `registration_open=false`, set registration timestamps to a closed interval, and leave the new setting false; assert `private.guardian_consent_start(...)` fails with `registration_closed`.
3. With the same closed registration interval, set `guardian_consent_requests_open=true`; assert an eligible 13–17 request is created with pending status and no guardian consent assertions pre-checked.
4. While that request switch is true and normal registration is false, assert an adult call to `public.register(...)` fails with `registration_closed`.
5. Assert a minor still cannot register before guardian verification, independent review, and participant assent.
6. Assert an under-13 request remains rejected with `under13_ineligible`.

Use the existing `start`, `registerMinor`, `newUser`, `sql`, and `fails` helpers. Keep tests serial as required by the existing database harness.

- [ ] **Step 2: Verify the relevant failure**

Run: `npm run test:db -- tests/db/guardian-consent.test.mjs`

Expected: the focused test fails because `guardian_consent_requests_open` does not yet exist and the guardian RPC still rejects all requests when registration is closed.

- [ ] **Step 3: Implement the additive migration**

Add the boolean column with `NOT NULL DEFAULT FALSE`. Replace only the closed-window condition inside `private.guardian_consent_start` so the request can proceed when the normal registration window is open or the independent guardian-request setting is true. Keep age checks, contact validation, relationship checks, rate limiting, token creation, consent versions, audit events, and service-role-only RPC grants unchanged.

Do not alter `private.register`'s registration-window condition. Do not change `registration_open` or registration timestamps. Do not grant browser roles direct access to private tables or functions.

- [ ] **Step 4: Verify the focused pass**

Run: `npm run test:db -- tests/db/guardian-consent.test.mjs`

Expected: all guardian-consent database tests pass, including the new default-off, closed-window request, adult-registration denial, minor-registration prerequisites, and under-13 cases.

- [ ] **Step 5: Run the database integration suite**

Run: `npm run test:db`

Expected: all database migration and database tests pass from a clean disposable database.

- [ ] **Step 6: Commit the passing deliverable**

```bash
git add supabase/migrations/20261225190000_guardian_consent_staging_gate.sql tests/db/guardian-consent.test.mjs
git commit -m "feat: separate guardian requests from registration gate"
```

### Task 2: Enforce the closed-registration staging gate in the Edge Function

**Files:**
- Create: `supabase/functions/_shared/guardian-request-gate.mjs`
- Create: `tests/unit/guardian-request-gate.test.mjs`
- Modify: `supabase/functions/guardian-consent/index.ts`

**Interfaces:**
- Export a pure `guardianRequestGate({ projectRef, registrationOpen, guardianRequestsOpen, stagingTestEnabled })` function from `guardian-request-gate.mjs`. It returns an allow/deny decision and a stable denial reason; it does not read environment variables or make network calls.
- The Edge Function derives `projectRef` from the configured `SUPABASE_URL`, reads the single `event_settings` row using the existing service-role client, and passes the actual time-window state, setting, and secret-presence boolean to the pure gate.
- The exact allowed staging project reference is the source constant `xsafidbgrjkkxwzddysc`; the test secret name is `GUARDIAN_CONSENT_STAGING_TEST_ENABLED`.
- Apply this gate only to `body.action === "request"`. Do not change public guardian-token `verify` or `withdrawal_confirm` handling, or reviewer authentication and role checks.

- [ ] **Step 1: Add focused failing unit tests**

Create Node test-runner cases for the pure gate:

1. Normal registration currently open is allowed without the staging secret.
2. Closed registration with guardian requests disabled is denied.
3. Closed registration with guardian requests enabled, exact staging project reference, and staging secret enabled is allowed.
4. Closed registration with the staging secret absent or false is denied.
5. Closed registration with a different project reference is denied even when the staging secret is true.
6. A malformed or unrecognized project reference is denied for the closed-registration path.

- [ ] **Step 2: Verify the relevant failure**

Run: `node --test tests/unit/guardian-request-gate.test.mjs`

Expected: the test command fails because the gate module does not yet exist.

- [ ] **Step 3: Implement the gate and Edge Function integration**

Implement the pure decision function. In the Edge Function's request action, read `registration_open`, `registration_opens_at`, `registration_closes_at`, and `guardian_consent_requests_open` from the `event_settings` row. Calculate normal registration availability using the same inclusive time-window semantics as the existing dashboard and database registration checks.

If normal registration is open, preserve the existing request path. If it is closed, require the guardian-request setting, the exact staging project reference parsed from `SUPABASE_URL`, and the secret value exactly equal to the string `true`; otherwise return the existing closed-registration denial response before calling the guardian RPC. If the settings row cannot be read or the project reference cannot be established, fail closed.

Keep the secret server-side. Do not include it in response bodies, logs, source maps, browser configuration, or email content. Do not change the three required guardian affirmations or any existing RPC arguments. Do not log raw tokens or personal data.

- [ ] **Step 4: Verify the focused pass**

Run: `node --test tests/unit/guardian-request-gate.test.mjs`

Expected: all six gate cases pass.

- [ ] **Step 5: Run affected repository checks**

Run: `npm run test:unit && npm run typecheck && npm run lint && npm run build`

Expected: all unit tests pass, TypeScript reports no errors, ESLint reports no errors, and the web build completes.

- [ ] **Step 6: Commit the passing deliverable**

```bash
git add supabase/functions/_shared/guardian-request-gate.mjs supabase/functions/guardian-consent/index.ts tests/unit/guardian-request-gate.test.mjs
git commit -m "feat: restrict closed guardian requests to staging"
```

### Task 3: Expose the guardian-request route without opening registration

**Files:**
- Modify: `web/src/app.ts`
- Modify: `tests/e2e/site.test.mjs` (existing Playwright suite and simulated Google/GitHub sign-in helper)

**Interfaces:**
- Consume `d.registration_open` and `d.settings.guardian_consent_requests_open` from the existing `get_my_dashboard` response.
- Preserve the existing `guardian-consent` Edge Function request payload and existing eligibility, guardian confirmation, reviewer and withdrawal routes.
- The unauthenticated registration-settings query may select the new boolean for consistent closed-state messaging, but it must not expose any private safeguarding record.

- [ ] **Step 1: Add focused failing browser tests**

Using the existing `visitor`, `signIn`, `gateway`, and disposable database fixtures in `tests/e2e/site.test.mjs`, extend `signIn` with an optional date-of-birth argument and verify:

1. With both controls false, the signed-in user sees the closed-registration screen and no guardian-request form.
2. With registration closed and guardian requests enabled, a signed-in user can reach the eligibility route and the 13–17 path presents the guardian request form.
3. In that same state, an adult date of birth produces a closed-registration message and never renders the adult registration form.
4. Under-13 remains excluded.
5. A minor with verified guardian consent does not see a usable registration form while normal registration remains closed.
6. With normal registration open, existing adult and eligible minor flows remain unchanged.

The existing gateway simulates provider sign-in and routes dashboard/database calls to the real disposable PostgreSQL functions; use it for the browser tests without external OAuth credentials. The guardian email Edge Function itself remains outside this simulated gateway and is covered by the gate unit tests plus later staging email verification.

- [ ] **Step 2: Verify the relevant failure**

Run: `bash scripts/test-db.sh tests/e2e/site.test.mjs`

Expected: the new assertions fail because the frontend currently gates eligibility only on `registration_open` and sends adults directly to adult registration after date-of-birth entry.

- [ ] **Step 3: Implement frontend state separation**

In `render(d)`, show the eligibility route when either normal registration is open or the guardian-request setting is enabled. In `eligibilityStart`, continue to route ages 13–17 to `minorRequest`; when normal registration is closed, show a clear closed-registration message for adults rather than invoking `adultRegistration`. Keep under-13 exclusion unchanged.

When guardian consent has already been verified but normal registration remains closed, show the closed-registration state instead of presenting a registration form that cannot be submitted. Preserve the current behaviour when normal registration is open. Keep all private data and tokens out of the dashboard response.

- [ ] **Step 4: Verify the focused pass**

Run: `bash scripts/test-db.sh tests/e2e/site.test.mjs`

Expected: the complete existing site browser suite and the new guardian staging-gate assertions pass against the disposable database and simulated sign-in gateway.

- [ ] **Step 5: Run full application checks**

Run: `npm run test:unit && npm run test:db && npm run typecheck && npm run lint && npm run build`

Expected: all automated unit and database tests pass, type checking and linting are clean, and the production web build succeeds. Run the repository's full e2e command when its required browser/auth environment is available.

- [ ] **Step 6: Commit the passing deliverable**

```bash
git add web/src/app.ts tests/e2e/site.test.mjs
git commit -m "feat: expose staging guardian request route"
```

## Staging verification handoff

After all three tasks are reviewed and their automated checks pass, perform a separate staging-only deployment and verification sequence:

1. Confirm the active Git branch and staging project reference before any deployment or migration.
2. Apply only the new migration to project `xsafidbgrjkkxwzddysc`.
3. Deploy only the updated `guardian-consent` function to that project.
4. Add `GUARDIAN_CONSENT_STAGING_TEST_ENABLED=true` only to the staging Edge Function secrets; do not retrieve or display existing secret values.
5. Confirm `registration_open=false` and the new guardian-request setting is false before beginning.
6. Enable `guardian_consent_requests_open=true` on staging only.
7. Use synthetic participant and guardian accounts to verify request creation, Resend delivery, guardian affirmative consent, reviewer conflict checks and independent review, participant assent gating, withdrawal and token replay/expiry protection.
8. Confirm an adult cannot register and a minor cannot register before every required approval, even while the guardian-request switch is enabled.
9. Disable `guardian_consent_requests_open` and remove the staging test secret after testing. Confirm normal registration remains closed.
10. Capture deployment IDs, migration status, test outputs, delivery evidence and final disabled settings. If email or browser testing cannot be completed, record it as an outstanding acceptance item.

## Unresolved externally observable decisions

- Whether to run the live staging email test immediately after automated checks or wait for a separate user instruction. No live email is sent by the implementation tasks themselves.
- Whether the optional browser end-to-end test can run in the current environment depends on the existing authenticated-session fixture and available browser execution; if unavailable, browser acceptance remains explicitly unverified.
