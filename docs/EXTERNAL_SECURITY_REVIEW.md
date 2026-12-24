# Independent external security review package

Status: prepared for an independent reviewer; **review not yet performed**.
Target: MUSITU Christmas Codefest 2026/27.
Repository: https://github.com/musitu-reviewer/musitu-christmas-codefest
Review target commit: 9b602463f9058f29fd84c9e88a24f66a3346ac3a3d43af1feb5b05490acc0610
Review environment: isolated staging only, after a dedicated Codefest Supabase project is approved and provisioned. No production credentials should be shared.

## Review objectives

Provide an independent, evidence-backed assessment of confidentiality, integrity, availability, tenant isolation, authentication, authorisation, abuse resistance, privacy and operational recovery. The reviewer must be independent of the implementation author and must not rely solely on the project's own test suite.

## In-scope assets and trust boundaries

- Public static website and generated browser bundles.
- Supabase Auth identities, OAuth callbacks, PKCE/session lifecycle and email-link recovery.
- PostgreSQL schema, SECURITY DEFINER functions, grants, RLS, triggers and migrations.
- Participant profile, team/invitation and submission data; organiser roles, moderation and exports.
- Email outbox, scheduled dispatcher, provider credentials and delivery/retry state.
- GitHub repository, CI workflows, build artefacts, deployment configuration and secrets.
- Backups, restore procedures, audit events and incident response.

Trust boundaries: unauthenticated browser → Supabase Auth; authenticated browser → PostgREST/RPC; participant → other participants/teams; participant → organiser functions; database outbox → email provider; CI → repository and deployment credentials; staging → backup storage.

## Required test coverage

1. **Identity and sessions:** OAuth state/PKCE validation, callback allowlists, account linking, email verification, session fixation, refresh/revocation, logout, recovery, replay and CSRF.
2. **Authorisation and isolation:** anonymous, participant, team member, moderator and admin permissions; horizontal/vertical privilege escalation; IDOR; cross-team reads/writes; role self-assignment; SECURITY DEFINER search_path and ownership; grants and RLS bypass.
3. **Input and browser security:** XSS/DOM injection, SQL injection, URL/SSRF, open redirects, CSP bypass, CSRF, clickjacking, MIME sniffing and unsafe external links.
4. **Business logic:** duplicate registration, invitation abuse/replay, concurrent acceptance/team-size races, stale revisions, deadline/timezone boundaries, late submissions, withdrawal/disqualification and audit integrity.
5. **Email and abuse:** enumeration, OTP/invitation spam, quota exhaustion, outbox idempotency, retry/backoff, poisoned payloads, recipient privacy, provider errors and secret leakage.
6. **Data and operations:** export authorisation, CSV formula injection, data minimisation/retention/deletion, backup encryption/access, restore integrity, RPO/RTO and rollback.
7. **Supply chain and CI:** dependency and lockfile integrity, action pinning, workflow permissions, secret scanning, artifact provenance, branch protection and untrusted PR execution.

## Required reviewer deliverables

- Signed report with reviewer identity/organisation, date, exact commit SHA, environment and tools/methods.
- Executive summary and scope/limitations.
- Findings with unique IDs, severity (CVSS 4.0 where applicable), affected component, reproducible steps, impact, evidence and remediation.
- Explicit statement of tested and untested areas.
- Retest report mapping every finding to a fixed commit and evidence.
- Residual-risk register with named risk owner and explicit acceptance; no silent waivers.

## Severity and release policy

Critical or High findings block registration. Medium findings must be fixed or explicitly risk-accepted by the organiser after independent review; Low/informational findings are tracked. All fixes require regression coverage and independent retesting. Any unresolved exploitable access-control, identity, privacy or data-integrity defect blocks registration regardless of numeric score.

## Evidence checklist

- [ ] Dedicated staging project and isolated test accounts provisioned.
- [ ] Reviewer granted least-privilege, time-limited access.
- [ ] Exact commit SHA and build artefact recorded.
- [ ] Database schema, grants, RLS and function inventory reviewed.
- [ ] All roles and cross-tenant boundaries exercised.
- [ ] OAuth and recovery flows tested against real provider applications.
- [ ] Findings report signed and delivered.
- [ ] Every finding remediated or formally risk-accepted.
- [ ] Independent retest completed on final candidate SHA.
- [ ] Organiser release decision recorded.

## Safety constraints

No testing against production or real participant data. No destructive load, denial-of-service, phishing, social engineering or third-party testing without explicit written scope. Use synthetic identities and data. Do not change DNS, deploy, spend funds, run irreversible migrations or send real email as part of this review without separate organiser authorisation.
