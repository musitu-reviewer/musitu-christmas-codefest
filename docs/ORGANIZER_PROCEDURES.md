# Organizer procedures for minors

## Before any real minor data is collected

- Confirm `registration_open = false` in staging and do not open public registration.
- Assign a named Safeguarding Lead and deputy; record private contact routes, availability and escalation authority.
- Assign an authorised privacy/data-protection owner and confirm the controller/processor register.
- Brief every organizer, judge, mentor, contractor and volunteer on the Safeguarding Policy and record acceptance.
- Confirm the participant and guardian documents have current version identifiers.
- Confirm the guardian contact email service, abuse/rate limits, expiry and delivery monitoring are configured without exposing service secrets.
- Run the DPIA review and record mitigations and residual risks.

## Guardian request handling

1. Receive a guardian-initiated request through the dedicated workflow.
2. Confirm the request is for an individual aged 13–17. Do not create an under-13 record.
3. Make the guardian read and affirm the current consent and privacy versions; optional publicity controls start unchecked.
4. Verify email contact with a short-lived single-use token.
5. Complete the separate human guardianship verification in accordance with [Guardian Verification](GUARDIAN_VERIFICATION.md).
6. Record approval/rejection, reviewer identity, method and timestamp in the restricted audit history. Never put sensitive evidence into public GitHub or ordinary participant notes.
7. Tell the guardian the outcome. If verified, the participant may then sign in and complete their own assent. Do not create the participant profile on the guardian's behalf.

## Participant registration and teams

The server—not the browser—must determine age, consent status and assent before approving a minor. A minor cannot call a review/approval function. Team operations must verify all members separately; one person's verified guardian consent never covers a teammate.

## Participant support and withdrawal

- Explain pending/verified/rejected/withdrawn states without disclosing another person's information.
- Process a guardian withdrawal promptly. Revoke event eligibility and pause event participation before handling ordinary administrative follow-up.
- Respect separate publicity choice withdrawal; stop new publicity use and record the change.

## Safeguarding reports

Route to the Safeguarding Lead and deputy only. Keep incident facts, allegations, identities and evidence in a restricted incident register. Do not place incident narratives in public issue trackers, general Slack/WhatsApp groups or routine registration tables. Use the incident response procedure and notify relevant people only where safe and lawful.

## Judges, mentors and prizes

Before a judge or mentor is assigned to a minor-facing activity, verify their role, obtain Code of Conduct acceptance, provide training and define a guardian-visible channel. For prizes, document guardian contact, eligibility check, approved recipient and delivery, tax/legal requirements and the child's safety. Publicity is never a prize condition.

## Retention and access review

Review access permissions regularly and after role changes. Remove access immediately when an organizer leaves. The ordinary participant-record deadline remains 12 July 2027. Guardian and incident data require separately documented retention and deletion decisions; do not retain merely because storage is cheap.
