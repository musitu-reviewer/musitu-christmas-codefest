# Operations: registration and safeguarding

## Secrets and access

Only the Supabase URL and publishable key reach the browser. Service-role keys, database passwords, OAuth client secrets, Resend/email secrets, guardian records and incident records must never be placed in the repository, browser build, logs, issue comments or chat. OAuth secrets remain in Supabase Auth. The guardian-consent Edge Function requires server-side service-role and email-provider secrets; it must fail closed when absent.

## Opening and closing registration

Registration is closed by default. No staging test or safeguarding workflow may set `registration_open = true`. A future opening action requires a separate owner instruction and is outside this implementation.

## Guardian consent operations

- Guardian records are stored in the private schema with RLS enabled and forced; no table access is granted to ordinary participant or anonymous roles.
- The guardian starts consent for one participant, reviews the approved notice and gives affirmative required consent. Optional publicity toggles remain false unless selected.
- An expiring, single-use email token verifies contact only. A human reviewer independently checks legal authority.
- Only the review function can set verified or rejected status, and participants cannot execute it.
- A verified guardian may withdraw consent through a separate expiring token. Withdrawal revokes the participant's eligibility and suspends their registration.
- Never place DOB or guardian contact in public profiles, dashboard response or ordinary support tickets.

## Restricted review

A designated reviewer records the guardian request ID, decision, reviewer, method category, timestamp and concise non-sensitive rationale. Do not attach ID scans, documents or recordings to GitHub. Access should be limited to the Safeguarding Lead/deputy and approved reviewer. Reviewers must not approve their own dependants.

## Participant queries and retention

Public profiles must never include DOB or guardian fields. Participant queries return only the participant's own ordinary profile and a generic eligibility state. Ordinary participant records are subject to the approved deletion/anonymisation deadline of 12 July 2027, subject to narrowly documented exceptions. Implemented deletion jobs must be verified before live collection.

## Safeguarding reports

Interim intake: support@mftintelligence.com, subject “Safeguarding concern”. Route immediately and privately to the designated Safeguarding Lead and deputy. Their actual names and secure escalation contacts must be recorded in the restricted organizer register before minor participation. Do not route incident narratives to ordinary administrators or public issue trackers.

## Data incidents

Follow [Incident Response](INCIDENT_RESPONSE.md). Assess the Zimbabwean S.I. 155/2024 regulation 17 notification timetable (24 hours to the Authority after awareness and 72 hours to affected data subjects where high risk), keep a restricted breach log and preserve necessary evidence. Verify the current requirements and submit the prescribed DP3 form where applicable.

## Testing

Use synthetic identities only. Database tests must run on disposable PostgreSQL; staging SQL checks must be read-only except for committed migrations applied after a successful backup. Never test by opening registration.
