# Security and accessibility release assessment

Assessment snapshot: 25 December 2026  
Repository: `musitu-reviewer/musitu-christmas-codefest`  
Scope: registration-only release and approved event-policy changes.

## Status

This is an organiser-facing engineering assessment based on source review, automated CI and the connected Supabase project. It is **not** an independent penetration test, a legal opinion, or a manual assistive-technology certification. Registration must remain closed until the open items below are resolved.

## Controls observed

- Supabase Auth uses the maintained `@supabase/auth-js` library with PKCE.
- The browser receives only the Supabase URL and a publishable key. The build rejects a Supabase secret/service-role key.
- Public tables have row-level security enabled. Anonymous users can read only event settings and tracks; signed-in users can read only their own profile.
- Browser clients have no direct table write grants. Registration changes use four database RPCs.
- RPCs derive the caller from `auth.uid()`; registration requires a verified email, current terms version, an open registration window and an affirmative 18+ attestation.
- Privileged functions use an empty `search_path`; execution is revoked from `PUBLIC` and `anon`, then granted to `authenticated` only.
- The database records the time of the age attestation. It does not collect date of birth or identity documents.
- The public pages apply a restrictive Content Security Policy and the static-host header file adds HSTS, nosniff, referrer and permissions policies. Confirm the chosen host actually serves `dist/_headers` before release.

## Automated evidence

The CI workflow runs:
- dependency installation and `npm audit --audit-level=high`;
- TypeScript type checking and ESLint;
- unit, PostgreSQL integration and Playwright browser tests;
- axe WCAG 2.1/2.2 A/AA checks across all public pages and the signed-in dashboard;
- responsive, contrast, overflow, form-label and keyboard skip-link checks;
- CodeQL analysis and Gitleaks history scanning.

The current PR's latest CI run must be green before merge. CI automation does not prove that a real Google/GitHub provider flow, a real second-user isolation test against hosted Auth, or an assistive-technology session has passed.

## Supabase advisor finding and mitigation

The current hosted project still reports four warnings because its existing public registration RPCs are `SECURITY DEFINER` functions. PR #18 adds a migration that moves their privileged bodies into the non-exposed `private` schema and leaves the PostgREST-facing public functions as `SECURITY INVOKER` wrappers. The private functions are granted only to `authenticated`; the public wrappers are also granted only to `authenticated`. All privileged functions use an empty `search_path` and derive identity from `auth.uid()`.

This mitigation is in the repository but has not yet been applied to the hosted project. After applying migrations to staging, rerun Supabase security advisors and verify the public-schema warnings disappear. If warnings remain, investigate rather than suppressing them. An independent reviewer must still inspect the private function bodies, schema exposure and grants before launch.

## Open release risks

1. Google and GitHub OAuth credentials and provider settings are not configured or tested.
2. Cross-provider same-email account behaviour has not been verified with real accounts.
3. Age eligibility currently uses a required self-attestation. It is not identity or age-document verification; legal counsel must decide whether this control is adequate.
4. Participant-record deletion/anonymisation by 12 July 2027 is a policy target, not an implemented automated job. Exceptions require documented approval and access restriction.
5. The live Supabase project is in London, UK. Zimbabwe data-protection licensing, DPO, processing records and cross-border transfer/notification obligations need qualified local review before collecting registrations.
6. No isolated staging database, restore rehearsal or rollback rehearsal has been accepted.
7. No manual screen-reader, keyboard-only end-to-end, 200% zoom or physical low-end Android acceptance has been recorded.
8. Main branch protection and required-check rules are not configured.
9. The release has no organiser console or audit log; moderation currently requires controlled database access. Teams, submissions and event email are outside this release.

## Release decision

**Not approved for opening registration.** Keep `registration_open = false`. Reassess only after provider setup, staging acceptance, legal approval, retention implementation, backup/restore and rollback rehearsals, manual accessibility checks, branch protection and independent security review are evidenced.
