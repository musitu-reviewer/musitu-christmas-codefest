# Production defect register

This register is based on the Stage 2 private HTML preview reviewed on 24 December 2026 and the repository branches available at that date. Prototype observations are distinguished from implementation and environment gaps.

| ID | Severity | Finding / evidence | Impact | Remediation | Verification |
|---|---|---|---|---|---|
| CF-001 | Critical | Stage 2 preview submits to `/api/*` routes, but the preview contains no server implementation. | Forms can appear operational without durable processing. | Replace simulated routes with authenticated Supabase Auth and PostgreSQL RPCs. | Exercise each flow against a real Supabase project; verify persisted rows. |
| CF-002 | Critical | Preview authentication is not backed by verified identity/session infrastructure. | Account spoofing and unauthorised access risk. | Google/GitHub OAuth and email OTP through managed Auth; server-side policy checks. | Real provider callback, recovery and negative authorisation tests. |
| CF-003 | Critical | Preview has no demonstrated persistent relational data model. | Registrations, teams and submissions may be lost or inconsistent. | Versioned migrations, RLS and transactional database functions. | Apply migrations to a clean Supabase project and run integration tests. |
| CF-004 | Critical | Preview does not enforce team membership, invitation lifecycle or four-person cap. | Team takeover, cross-team access and oversized teams. | Transactional membership functions, expiry, locking and database trigger. | Concurrent acceptance and full-team tests. |
| CF-005 | Critical | Preview submission path does not demonstrate ownership checks or deadline enforcement. | Unauthorised edits and invalid competition entries. | Owner/team-scoped RPCs, revision history and configurable deadline policy. | Cross-user edit attempts and boundary-time tests. |
| CF-006 | High | Preview has no protected organiser administration or audit trail. | Participant data exposure and untraceable moderation. | Database-enforced roles, least privilege and audit records. | Participant/moderator/admin permission matrix. |
| CF-007 | High | Preview has no verified transactional email delivery. | Verification, invitations and confirmations may never arrive. | Durable outbox, retrying dispatcher and provider monitoring. | Provider sandbox delivery and retry/failure tests. |
| CF-008 | High | Privacy, terms and conduct content are not final legal approvals. | Participants may be asked to accept incomplete or inaccurate terms. | Organiser and legal review before registration is opened. | Written approval and versioned policy publication. |
| CF-009 | High | OAuth providers, database project, email provider and hosting are not evidenced as configured. | Production sign-in and notifications cannot be verified. | Configure managed services and secrets outside source control. | End-to-end production-like smoke test without exposing secrets. |
| CF-010 | Medium | Preview contains obsolete targets (500 registrations, 100 builders, 50 demos, 20 partners). | Misleading public event information. | Remove achieved-looking figures; approved 2,000/1,000/500 are targets only. | Content assertions and organiser review. |
| CF-011 | Medium | Programme time-of-day, eligibility/age rules, prizes, judges and late policy remain unconfirmed. | Ambiguous participant expectations. | Keep only approved dates and disclose unannounced details; obtain organiser decisions. | Signed-off event decision record. |
| CF-012 | Medium | Accessibility and real-device performance have not been independently audited. | Excludes participants and degrades mobile experience. | Keyboard, screen-reader, contrast and real-device testing. | axe/WCAG review and representative Android/tablet/desktop checks. |

## Defects found in the implementation (24 December 2026 review)

Each had a reproducing test or reproduction before the fix.

| ID | Severity | Finding | Impact | Fix | Verification |
|---|---|---|---|---|---|
| CF-013 | Critical | An entry withdrawn by a moderator could be resubmitted by the entrant. | Moderation had no effect. | `locked` flag and trigger (0004). | tests/db/moderation.test.mjs |
| CF-014 | High | Disqualifying a team owner left a team nobody could manage. | Team stuck. | Member removed, ownership passes (0004). | Same |
| CF-015 | High | A disqualified solo entry stayed "submitted". | Disqualified work could be judged. | Entry withdrawn and locked (0004). | Same |
| CF-016 | High | `invitation_accepted` had no email template. | Every such message failed. | Template added. | tests/unit/email.test.mjs |
| CF-017 | High | Email showed UTC times labelled Africa/Harare. | Participants told the deadline was 21:59, not 23:59. | Converted to Harare time. | Same |
| CF-018 | High | Nothing queued deadline reminders or ran the dispatcher. | No reminders or mail. | Scheduled workflow. Not yet run against real services. | Unit test of `run` |
| CF-019 | High | A provider quota (HTTP 429) used up all retries. | Mail permanently lost. | `defer_email` (0004). | Database and unit tests |
| CF-020 | High | `sb_` API keys were also sent as bearer tokens, which Supabase documents as rejected. | Sign-in and mail could fail on a new project. | Header rule in client and dispatcher. | Unit test (dispatcher); staging needed |
| CF-021 | Medium | Email had no link to the site. | Invitees could not find where to accept. | Dashboard link added. | Unit test |
| CF-022 | Medium | Hand-written sign-in code. | Unmaintained security code. | Replaced with `@supabase/auth-js`. | Browser tests (simulated provider) |
| CF-023 | High | Every re-save of a submitted entry emailed the whole team (up to 240 an hour). | Email quota exhausted. | One receipt per person per hour (0004). | tests/db/moderation.test.mjs |
| CF-024 | Medium | Team names could carry web addresses into invitations; no per-recipient cap. | Phishing and spam. | Stricter names, three invitations per address per day, unsent mail cancelled. | Same |
| CF-025 | Medium | Deleting an account could leave an empty team with a submitted entry, and queued mail. | Ghost entry judged; data retained. | Team closed, mail purged. | Same |
| CF-026 | Medium | Withdrawing first prevented disqualification. | Rule-breaker could re-register. | Withdrawn people can be disqualified. | Same |
| CF-027 | Medium | All teammates could read invitee addresses. | Contradicted the privacy page. | Owner, invitee and admins only. | Same |
| CF-028 | Low | A locked draft could never be restored. | Entry stuck. | Restore unlocks it. | Same |

Open: a moderator lock applies to one entry. A person can start another by changing team, so
disqualify the person when that matters. CF-012 is partly addressed by automated axe checks;
screen-reader and real-device testing remain.

The Stage 2 prototype is not in this repository, so CF-001 to CF-007 and CF-010 could not be
re-checked in this review.

## Existing repository work and evidence

- `feat/database` contains PostgreSQL migrations, RLS policies and database tests.
- `feat/web` contains the static public site, participant dashboard, organiser area and browser tests.
- PR #5 and PR #6 are open; PR #6 is stacked on PR #5.
- The CI run for PR #6 at commit `a1ab6345904ac9058d824211cc58ae60210ec92c9b22f7bcc9b42e04ff11bd5d` completed successfully (workflow run 51518973029).
- Earlier PR #5 CI run 51517320007 failed during checkout before the database test command ran. A later successful run must be verified before treating database CI as green.
- Local test claims in PR descriptions are not equivalent to real Supabase/OAuth/provider acceptance.

## Exit condition

No critical defect is considered closed solely because a mock or local shim passes. Production integrations require a configured non-production environment and recorded end-to-end evidence.
