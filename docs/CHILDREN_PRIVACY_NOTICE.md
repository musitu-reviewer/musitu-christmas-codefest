# Children’s privacy notice

**Version:** children-privacy-2026-12-25-v1  
**For:** participants aged 13–17 and their parents/legal guardians  
**Status:** approved policy text for staging implementation; legal interpretation and final controller disclosures remain under internal MUSITU review.

## Who is responsible

MUSITU is the event organiser and proposed data controller. Contact the event privacy/safeguarding intake at support@mftintelligence.com. The Safeguarding Lead and privacy responsible person must be appointed and recorded internally before live child-data processing.

## What we process

For a minor's entry, the planned minimum data is:
- participant's sign-in email and Supabase authentication identifier;
- date of birth, used to validate the age band and stored only in the restricted private eligibility/consent records;
- guardian name, email, optional phone and declared relationship;
- guardian consent and privacy-document versions, affirmative choice and timestamps;
- guardian contact-verification and human-review outcome, method, reviewer and audit history;
- participant assent version and timestamp;
- optional photography, video and marketing choices, each stored separately; and
- registration, team and safeguarding records only as needed to operate the event safely.

Guardian information, date of birth, review notes, verification tokens and incident reports are not included in public pages, public profiles, ordinary participant queries or the dashboard response. Identity-document images and biometric data are not collected by default.

## Why we use it

We use these details only to check age eligibility, obtain and verify guardian permission, record the participant's independent assent, operate the event, administer safety measures, respond to reports, manage prizes appropriately and meet documented legal obligations. Optional publicity data is used only where the separate permission applies.

## Who receives it and where

The platform uses Supabase for authentication and the PostgreSQL database, in the London, United Kingdom region. The website is hosted on Cloudflare Pages. Google and GitHub provide OAuth sign-in. The guardian-contact workflow is designed to use a transactional email processor only when configured. These providers and their current regions, sub-processors, data-processing terms and international-transfer mechanisms must be recorded in the internal processor register before live processing. The Zimbabwean regulatory notification requirements for transfers outside Zimbabwe must be assessed and completed where applicable.

MUSITU does not sell children's information or use it for targeted advertising. Publicity permission is separate and optional.

## How long we keep it

The approved ordinary participant-record deadline is 12 July 2027 (six months after results). Guardian consent and eligibility information linked to an ordinary entry should be deleted or irreversibly anonymised by that date unless a specific, documented legal, prize, safeguarding or dispute need justifies a narrower retention exception. Verification tokens are single-use and expire; they must be deleted or rendered unusable after expiry/consumption. Incident records have a separate restricted retention schedule based on the issue and applicable obligations. The deletion/anonymisation job and evidence are not yet confirmed as implemented.

## Your choices and rights

A guardian can withdraw consent. A participant can decline assent and stop participating. Photography, video and marketing choices are optional and separately withdrawable. You or your guardian may contact support@mftintelligence.com to request access, correction or deletion, raise a concern, or ask how information is used. Requests are handled with regard to the participant's safety and applicable legal rights.

## Safety

Only specifically authorised safeguarding/verification personnel may access guardian or incident records. Judges, mentors, organizers and other participants receive only the information needed for their assigned event duties. A concern about a child's safety is escalated to the designated Safeguarding Lead; access to the report is restricted.

## Staging status

The development environment is closed to registration. Do not submit real child or guardian information to staging. Test workflows use synthetic identities only. The website must keep `registration_open = false` until the owner explicitly authorises any separate opening decision.

## Legal review notes

Zimbabwe's Cyber and Data Protection Act [Chapter 12:07], S.I. 155 of 2024 and POTRAZ's guideline on processing children's personal information are relevant. S.I. 155 requires parent/legal-guardian consent, reasonable efforts to verify it, regular child-data DPIAs and privacy by design/default; it also restricts automated decisions affecting children's rights. The controller's licensing, DPO, processing notifications, data-transfer notifications, breach response and processor contracts must be internally assessed and documented. This notice is not a legal opinion or a representation that those obligations have already been completed.

Primary references:
- [S.I. 155 of 2024 — POTRAZ copy](https://www.potraz.gov.zw/wp-content/uploads/2025/02/sI-155-of-2024-Cyber-and-Data-Protection-Normal_240913_1250178.pdf), especially regulations 10, 12–14 and 16–17.
- [POTRAZ / Veritas: Cyber and Data Protection Implementation Guideline on Processing Children's Personal Information](https://www.veritaszim.net/node/7801).
- [Cyber and Data Protection Act [Chapter 12:07] — POTRAZ](https://www.potraz.gov.zw/).
