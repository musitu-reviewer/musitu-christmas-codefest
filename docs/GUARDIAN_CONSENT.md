# Parent and legal guardian consent

**Version:** guardian-consent-2026-12-25-v1  
**Status:** Approved policy text for staging implementation; not a live registration form while registration is closed.

## Who may provide consent

A parent or legal guardian may initiate consent for one named participant aged 13–17. Consent must be individual to that participant. A person who is not the participant's parent or legal guardian must not certify that they hold that authority.

The guardian must confirm that they have parental responsibility or lawful authority to make this decision, that the information they provide is accurate, and that they understand that MUSITU may ask follow-up questions before granting access.

## Information requested

The guardian workflow is designed to collect only:
- participant email address used for the participant's own Google/GitHub sign-in;
- participant date of birth, solely to determine the 13–17 eligibility band;
- guardian name, email address, optional phone number and declared relationship;
- affirmative consent, consent-document and privacy-notice versions, and timestamps;
- optional, separately selected publicity permissions; and
- restricted verification outcome, method, reviewer and audit timestamps.

No identity document, passport number, national ID number, biometric, home address, school, health information or child's photograph is requested by default. A safeguarding reviewer must not request an identity document unless a documented necessity and a separate approved retention/deletion procedure exist.

## Consent presented to the guardian

The guardian must actively confirm each required statement (no preselected checkbox):
1. I am the participant's parent or legal guardian and have authority to give this consent.
2. I have read the Children’s Privacy Notice and understand what information MUSITU will process and why.
3. I consent to the named 13–17-year-old participating in MUSITU Christmas Codefest subject to its rules and safeguarding arrangements.
4. I understand that MUSITU must verify this consent and my guardianship before the participant receives approved access, and that email verification alone does not establish guardianship.
5. I understand how to contact MUSITU and how to withdraw consent.

The system records the exact document versions and the time of the affirmative submission. The guardian must be able to correct a pending request or contact MUSITU if an entry is inaccurate.

## Optional permissions

These are separate, unchecked by default and not a condition of participation:
- photography/public display;
- video recording/public display; and
- marketing, promotional messages or promotional reuse.

A choice in one category does not imply consent in another. No refusal may be treated as a negative eligibility signal.

## Contact verification and human review

The guardian's nominated email address is verified using an expiring, single-use token. This proves access to that mailbox only. MUSITU must then perform an independent, documented human review of guardianship authority before changing consent to `guardian_consent_verified`. Review methods and escalation are set out in [Guardian Verification](GUARDIAN_VERIFICATION.md).

## Withdrawal

A guardian may withdraw consent using the secure guardian contact workflow or by contacting the safeguarding channel. A verified withdrawal immediately changes the consent state to `guardian_consent_withdrawn`, revokes minor eligibility and suspends the participant's event access. Optional publicity permissions can also be withdrawn separately. A withdrawal must not be blocked by the participant.

## Status meanings

- `guardian_consent_pending`: affirmative consent recorded; contact and review not complete.
- `guardian_verification_required`: contact mailbox verified; human guardianship review is still required.
- `guardian_consent_verified`: both required checks passed; the participant still must sign in and assent.
- `guardian_consent_rejected`: review did not establish authority or consent.
- `guardian_consent_withdrawn`: consent was withdrawn; minor access is revoked.

## Important limitation

MUSITU does not make an automated legal finding that a person is a guardian. A system status may change to verified only after the designated human reviewer records a defensible method and decision. No guardian record is visible in public profiles or ordinary participant queries.
