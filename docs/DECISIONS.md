# Architecture and event decisions

Current as of 25 December 2026.

## Approved event facts

- MUSITU Christmas Codefest 2026/27, organised by MUSITU. Support: support@mftintelligence.com.
- Event 2–12 January 2027, Africa/Harare (UTC+2). Build opens 2 January 00:00; submissions close 9 January 23:59:59; judging ends 12 January 17:00; results are announced 12 January 18:00. These times are organiser-approved.
- Registration window: 24 December 2026 00:00 through 9 January 2027 23:59:59 CAT. The opening timestamp is in the past; registration remains technically closed until the owner separately authorises opening.
- Targets, not achieved figures: 2,000 registrations, 1,000 active builders, 500 submissions.
- Eight tracks and the judging weights are in `config/event.json`.
- Three winning teams, at most four people per team, solo entry allowed.
- **Eligibility:** adults aged 18 or older on the date of registration may register independently. Participants aged 13–17 may participate only after verified individual parental/legal guardian consent and their own participant assent. Participants under 13 are excluded from the ordinary Google/GitHub OAuth route; no under-13 route exists. Every minor on a team must independently satisfy the same conditions.
- International participation is permitted wherever lawful, subject to applicable local requirements.
- Ordinary participant records must be deleted or anonymised by 12 July 2027 (six months after results), except minimum winner, prize, audit, safeguarding or legal records retained only as necessary with a documented reason. This is an organiser-approved policy, not a statement of statutory retention.
- Kiro is optional and never affects eligibility, judging or winning.
- `registration_open` remains false throughout staging implementation and testing. Public registration is not authorised.

## Minor participation approval

The owner approved the complete Minor Participation, Parental Consent & Safeguarding Pack on 25 December 2026. The approved rules are implemented in:
- `docs/ELIGIBILITY_POLICY.md`
- `docs/GUARDIAN_CONSENT.md`
- `docs/PARTICIPANT_ASSENT.md`
- `docs/CHILDREN_PRIVACY_NOTICE.md`
- `docs/SAFEGUARDING_POLICY.md`
- `docs/GUARDIAN_VERIFICATION.md`
- `docs/ORGANIZER_PROCEDURES.md`
- `docs/INCIDENT_RESPONSE.md`
- `docs/MINOR_PARTICIPATION_RELEASE_CHECKLIST.md`

The documents and system must be reconciled if any event terms, privacy notice, prize rules or application architecture contradict this decision.

## Architecture

| Concern | Choice | Reason |
|---|---|---|
| Public site | Static HTML built from one JSON configuration | Small, cacheable, no client framework. Only the dashboard loads script. |
| Identity | Supabase Auth, Google and GitHub, via maintained PKCE auth client | No passwords to store. |
| Data | Supabase PostgreSQL with committed migrations | Constraints and row-level security. |
| Writes | Database functions only | Browser clients do not receive direct table write privileges. |
| Guardian records | Restricted private schema; RLS enabled and forced; no ordinary participant table access | Keep guardian contact, DOB and review data out of public profiles and REST table reads. |
| Guardian verification | Single-use email contact token plus independent human authority review | Email ownership is not proof of guardianship. |
| CI | GitHub Actions: types, lint, unit, database, browser, audit, CodeQL, secret scan | Reproducible evidence. |

## Privacy and safeguarding decisions

- Store the participant date of birth only in restricted eligibility/consent records; never in ordinary profiles, public responses or logs.
- Do not collect identity-document images or biometrics as standard verification.
- Store consent and assent document versions and timestamps; keep state transitions in an audit history.
- Photography, video and marketing permission are separate, optional, unchecked by default and withdrawable.
- Human review is required before guardian status becomes verified. Decisions affecting child participation must not rely solely on automated guardianship assessment.
- A Safeguarding Lead and deputy must be assigned and trained before real minors are admitted. The role is not staffed until named and recorded privately.
- The event support address is the interim safeguarding report intake until the named role's secure route is confirmed.
- Prize rules must provide a guardian-visible process and must not condition prizes on publicity consent.

## Data protection and legal review authority

The internal MUSITU owner review remains the release authority. External legal review is not added as a mandatory software or workflow gate. The owner must nevertheless assess unresolved statutory duties before live child-data processing, including controller licensing, DPO appointment/notification, processing and international-transfer notifications, processor agreements, rights requests, retention and incident notification. This engineering work does not certify legal compliance.

## Current implementation boundary

Website, legal-page drafts, Google and GitHub sign-in, adult/minor eligibility and guardian-consent workflow are in scope for this staging implementation. Team and submission operations remain a separate product feature; the database provides a reusable per-member eligibility check, but no team-registration feature is claimed here.

## Open operational decisions

1. Name and train the Safeguarding Lead and deputy.
2. Confirm final processor inventory, contractual terms and locations.
3. Confirm prize design and guardian-visible prize delivery.
4. Approve any data-retention exception beyond 12 July 2027 with a specific reason.
5. Complete manual staging acceptance, including Android/accessibility regression.
