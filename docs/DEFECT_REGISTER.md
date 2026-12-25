# Defect register: registration release

CF-001 to CF-012 were recorded on 24 December 2026 against a private Stage 2 HTML preview. The preview
is not in this repository, so its findings have not been re-checked. Findings about teams, submissions,
moderation and email (CF-013 to CF-019, CF-021, CF-023 to CF-028) belong to later releases and are
recorded in pull request #9.

"Addressed" means covered by automated tests against a local database and a simulated sign-in provider.
It does not mean verified against real services.

| ID | Severity | Finding | Impact | Remediation | Verification | State |
|---|---|---|---|---|---|---|
| CF-001 | Critical | Preview posts to `/api/*` routes that have no server. | Forms look like they work but store nothing. | Real database functions. | Exercise on a real Supabase project. | Addressed for registration |
| CF-002 | Critical | Preview sign-in has no verified identity or session. | Spoofed accounts. | Google and GitHub through Supabase Auth. | Real provider sign-in. | Addressed; providers not configured |
| CF-003 | Critical | Preview has no persistent data model. | Lost registrations. | Versioned migration with row level security. | `tests/db`; apply to a real project. | Addressed for registration |
| CF-004 | Critical | Preview does not enforce team rules or the four-person limit. | Cross-team access. | Teams release. | Concurrency tests. | Later release |
| CF-005 | Critical | Preview submissions lack ownership and deadline checks. | Invalid entries. | Submissions release. | Cross-user and boundary tests. | Later release |
| CF-006 | High | Preview has no protected organiser area or audit trail. | Data exposure. | Organiser release. | Role matrix. | Later release |
| CF-007 | High | No verified transactional email. | No confirmations. | Email release. | Provider delivery test. | Later release |
| CF-008 | High | Privacy, terms and conduct are not approved. | People accept unfinished terms. | Organiser and legal review. | Written approval. | Open |
| CF-009 | High | No sign-in providers, database or hosting configured. | Cannot launch. | Launch runbook. | Staging acceptance. | Open |
| CF-010 | Medium | Preview shows obsolete targets. | Misleading information. | No achieved-looking figures. | Unit test. | Addressed |
| CF-011 | Medium | Times, eligibility, prizes and judges unconfirmed. | Unclear expectations. | Say what is unconfirmed. | Organiser decision record. | Open |
| CF-012 | Medium | No screen-reader or real-device accessibility check. | May exclude people. | Manual checks. | Staging acceptance. | Open; automated axe checks only |
| CF-020 | High | `sb_` API keys were also sent as bearer tokens. | Sign-in could fail on a new project. | Send them as `apikey` only. | Staging. | Addressed; unverified on a real project |
| CF-022 | Medium | Hand-written sign-in code. | Unmaintained security code. | `@supabase/auth-js`. | Browser tests. | Addressed |
| CF-029 | Low | Two simultaneous first registrations both succeeded and the second overwrote the first. | Stored details could differ from what the person saw accepted. | Replace only withdrawn rows. | `tests/db/registration.test.mjs` | Addressed |
| CF-030 | High | A failed sign-out request could leave the session on a shared computer. | Next person sees the account. | Always remove the local session. | Browser test. | Addressed |
| CF-031 | Medium | Names such as "T.Moyo" were refused as web addresses. | People could not register with their name. | Match common web endings only. | `tests/db` | Addressed |
| CF-032 | Medium | A dashboard that failed to load offered no retry or sign-out. | Person stuck. | Retry and sign-out panel. | Browser test. | Addressed |
| CF-033 | Low | A track change after the deadline was ignored but reported as saved. | Misleading message. | Refuse with an explanation. | `tests/db` | Addressed |
| CF-034 | High | A freshly deployed database accepted registrations under unapproved terms. | Invalid consent. | `registration_open` defaults to false. | `tests/db`, browser test. | Addressed |
