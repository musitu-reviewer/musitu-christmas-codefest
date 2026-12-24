# Staging, backup, restore and rollback acceptance runbook

Status: procedure prepared; **staging is not provisioned and no restore/rollback rehearsal has been performed**.
Applies to: MUSITU Christmas Codefest 2026/27.
Production actions require separate explicit organiser authorisation.

## 1. Environment separation

- Use a dedicated Codefest staging Supabase project, hosting preview and test OAuth applications.
- Do not reuse AXIOM, LIFELINE or another MUSITU project's database, Auth, storage, DNS or credentials.
- Use synthetic accounts and data only. Keep staging and production secrets in separate secret stores.
- Staging must not send email to real participants. Use provider test mode or controlled allow-listed inboxes after approval.
- Record project identifiers, region, plan/limits, data classification, owner and cost before provisioning. Obtain explicit authorisation before creating paid resources.

## 2. Pre-deployment evidence

- [ ] Reviewed PR merged only after required CI passes and independent GitHub approval is recorded.
- [ ] Exact source commit SHA, build artefact digest and dependency lockfile captured.
- [ ] Configuration inventory checked; no service-role, database or email secret in browser assets.
- [ ] Dedicated staging project and OAuth callback/redirect allowlists independently verified.
- [ ] Migration plan lists every migration, expected schema change, lock/availability impact and rollback compatibility.
- [ ] Baseline database snapshot and provider configuration export completed.
- [ ] Restore point location, encryption, access owner and retention recorded.
- [ ] Smoke tests and security/accessibility test accounts prepared.

## 3. Staging deployment rehearsal

1. Confirm staging target identity and verify it is not production.
2. Capture a fresh backup/snapshot and record its identifier and timestamp.
3. Deploy the exact reviewed artefact to staging only.
4. Apply migrations only to the dedicated staging database, after a human reviewer confirms the plan.
5. Verify migration history and schema objects, RLS, grants, functions and indexes.
6. Test Google and GitHub login, email-link recovery, registration, session refresh, logout and account isolation using test identities.
7. Test all public pages, forms, status/error messages, keyboard-only navigation and responsive behaviour.
8. Verify email outbox using controlled test recipients; test success, failure, retry and duplicate suppression.
9. Run smoke tests, dependency scans, security checks and independent WCAG/security reviews.
10. Record timings, logs, screenshots, test results and unresolved defects. No production promotion is implied.

## 4. Backup and restore rehearsal

- Identify backup type, point-in-time capability, retention, encryption and recovery permissions.
- Verify backup completion and integrity before any migration.
- Restore to a new isolated staging recovery target, never over the source.
- Verify schema/migration history, row counts, referential integrity, RLS/grants, Auth identity mapping and application smoke tests.
- Record recovery point objective (RPO) and recovery time objective (RTO) actually achieved; do not invent targets.
- Confirm restored data is synthetic and any test secrets are rotated or invalidated.
- Retain signed evidence: backup ID, restore target, timestamps, operator, checksums/validation and observed RPO/RTO.

## 5. Rollback rehearsal

Prefer forward-fix for additive schema changes. A destructive or irreversible migration is prohibited without explicit authorisation and a separately reviewed recovery plan.

For each staging release:
1. Identify the last known-good artefact and compatible schema state.
2. Exercise application rollback to that artefact.
3. Confirm old and new application versions are compatible with the database during the rollback window.
4. Where schema rollback is unsafe, demonstrate restore to a separate target and document controlled cutover steps; do not drop or overwrite the source.
5. Verify login, registration, reads/writes, audit records and email queue consistency after rollback.
6. Record data-loss boundary, RPO/RTO, operator actions, failures and corrective actions.

## 6. Production activation checklist — blocked until explicit approval

- [ ] External security review completed; findings fixed and independently retested.
- [ ] WCAG 2.2 AA review completed; findings fixed and independently retested.
- [ ] Legal and organiser approvals complete.
- [ ] Staging acceptance signed.
- [ ] Backup restore and rollback rehearsals pass with recorded evidence.
- [ ] Dedicated production project and secrets independently verified.
- [ ] Required CI green and independent approval recorded on each PR.
- [ ] Explicit organiser authorisation for deployment, DNS, any spend and production migration separately obtained.

No registration activation, DNS change, production deployment, paid-resource creation, production migration or irreversible data operation is authorised by this runbook.
