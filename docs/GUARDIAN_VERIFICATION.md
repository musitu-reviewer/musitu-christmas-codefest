# Guardian identity, authority and consent verification

**Purpose:** establish reasonable confidence that an affirmative consent was given or authorised by the participant's parent/legal guardian.

## Two separate checks

1. **Contact verification** confirms the nominated guardian controls the email address. It uses a random, high-entropy, single-use token with a short expiry. Only a token hash is stored. Consumed tokens cannot be replayed.
2. **Guardianship verification** is a separate human review. Email possession, a matching email domain, an unchecked box, or a token click is not proof of parental/legal authority and must never mark consent verified.

## Review sequence

1. Confirm the participant is aged 13–17 on the intended registration date and that the participant email is the one they will use for Google/GitHub sign-in.
2. Confirm the guardian's email contact was verified. Record its timestamp.
3. Review the declared relationship and the guardian's affirmative authority statement.
4. Make a proportionate independent check, such as a guardian callback through a separately verified contact route, a scheduled guardian-visible video conversation, or confirmation from a trusted institution only where it is appropriate and lawful. Do not contact a school or other institution without a clear necessity and a disclosed purpose.
5. Where there is a dispute, inconsistent information, a non-parent carer, a court order or uncertainty over parental responsibility, pause the request and escalate to the Safeguarding Lead. Ask for only the minimum further information necessary. Do not ask a child to resolve an adult guardianship dispute.
6. Record the reviewer, date/time, decision, method category and concise non-sensitive rationale. Do not retain copies of IDs, court papers or recordings by default.
7. Set `guardian_consent_verified` only after both contact and human authority checks pass. Otherwise leave pending/verification-required or reject with a neutral explanation.

## Permitted review outcomes

- **Verified:** the review is satisfied on a recorded method and the guardian's affirmative consent is still current.
- **Rejected:** the authority is not established, consent is not affirmative, or material inconsistencies remain.
- **Verification required:** more information or a second review is needed.
- **Withdrawn:** the guardian has withdrawn consent.

A second reviewer should be used for contested or high-risk cases where available. A reviewer must not approve their own child's consent request.

## Identity documents

MUSITU does not request or store government identity documents as the standard process. If a particular case demonstrates a necessity, the reviewer must first record why lesser-intrusion checks are insufficient, obtain internal safeguarding/privacy authorisation, define secure access and a deletion deadline, and never put the document in GitHub, email threads, general support tickets, logs or the participant profile. This exception is not enabled in the current implementation.

## Access controls and audit

Guardian records are in the private database schema, with RLS enabled and forced. No table grants are made to `anon` or `authenticated`; privileged changes occur through restricted functions. Human review functions are not callable by participants. Audit events record state transitions without duplicating guardian contact or identity-document data.

## Withdrawal

A guardian can request a secure withdrawal link to the verified email address. The link token is single-use and expires. Confirmation marks consent withdrawn and suspends the linked minor's eligibility. Direct contact to the safeguarding channel remains available if the guardian cannot use the link.
