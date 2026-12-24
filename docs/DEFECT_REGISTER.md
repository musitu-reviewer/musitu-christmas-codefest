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

## Existing repository work and evidence

- `feat/database` contains PostgreSQL migrations, RLS policies and database tests.
- `feat/web` contains the static public site, participant dashboard, organiser area and browser tests.
- PR #5 and PR #6 are open; PR #6 is stacked on PR #5.
- The CI run for PR #6 at commit `a1ab6345904ac9058d824211cc58ae60210ec92c9b22f7bcc9b42e04ff11bd5d` completed successfully (workflow run 51518973029).
- Earlier PR #5 CI run 51517320007 failed during checkout before the database test command ran. A later successful run must be verified before treating database CI as green.
- Local test claims in PR descriptions are not equivalent to real Supabase/OAuth/provider acceptance.

## Exit condition

No critical defect is considered closed solely because a mock or local shim passes. Production integrations require a configured non-production environment and recorded end-to-end evidence.
