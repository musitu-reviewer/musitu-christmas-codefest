# Internal privacy and legal review brief — MUSITU Christmas Codefest 2026/27

**Purpose:** document questions for the owner's internal review of eligibility, children's data, terms, privacy notice, safeguarding and cross-border processing. This is an engineering brief, not legal advice.

## Organiser and service

- Organiser/controller candidate: MUSITU, Zimbabwe.
- Contact: support@mftintelligence.com.
- Event: online build event, 2–12 January 2027, Africa/Harare (UTC+2).
- Approved eligibility: adults 18+ may register independently; ages 13–17 require individual verified parent/legal-guardian consent plus participant assent; under-13s are excluded from ordinary OAuth registration and no alternate route is provided.
- Staging Supabase database is in London, United Kingdom. Website staging is on Cloudflare Pages. Sign-in uses Google and GitHub. Guardian email delivery requires a configured transactional email processor.
- Planned minor data: participant email/account ID, DOB in private eligibility storage, guardian name/email/optional phone/relationship, consent/assent versions and timestamps, contact verification, human review and separate optional publicity settings. No identity-document images or biometric data are collected by default.

## Zimbabwe framework — issues requiring owner assessment

S.I. 155 of 2024, made under the Cyber and Data Protection Act [Chapter 12:07], includes:
- controller licensing for persons determining purposes and means of processing, subject to the regulation's scope and exceptions;
- notifications to the Authority including processing activities and intended international transfers/sharing;
- written DPO appointment notification and DPO qualification/certification requirements;
- children's data: guardian consent, reasonable efforts to verify that consent, regular DPIAs, privacy by design/default, and limits on automated decisions affecting children's rights;
- security measures, restoration and testing; and
- personal-data breach notification within 24 hours of awareness; data-subject communication within 72 hours where a breach is likely to create high risk, plus record/investigation obligations.

Primary source: [POTRAZ S.I. 155/2024 PDF](https://www.potraz.gov.zw/wp-content/uploads/2025/02/sI-155-of-2024-Cyber-and-Data-Protection-Normal_240913_1250178.pdf). Also consider the [POTRAZ/Veritas guideline on processing children's personal information](https://www.veritaszim.net/node/7801).

## Internal questions to resolve

1. What legal person is the controller and does it need a controller licence, and in which tier?
2. Has a qualified/certified DPO been appointed and notified using the prescribed DP2 form? Regulation 12 requires appointment and written notification.
3. Have all required processing and foreign-transfer notifications been made to POTRAZ, and are any safeguards/approvals necessary?
4. What processor agreements and sub-processor terms apply to Supabase, Cloudflare, Google, GitHub and the transactional email provider, including actual access/processing countries?
5. Does the selected independent guardian-verification method constitute reasonable efforts in each case, and how are parental responsibility disputes handled?
6. How are children's access, correction, deletion, objection and guardian-represented rights requests handled?
7. Is the 12 July 2027 ordinary-record deletion deadline appropriate, and what narrow legal/prize/safeguarding exceptions apply?
8. Are event prizes, guardian communications, taxation, payment recipient and delivery arrangements suitable for minors?
9. Which breach notification/contact procedures apply in practice?
10. Do public event rules and any code-of-conduct filing require further regulator interaction?
11. For international participants, does the event's targeting or monitoring bring additional UK/EU/US child-data rules into scope? Assess by jurisdiction and actual service activity; database geography alone does not answer this.

## Additional current legal findings (25 December 2026)

S.I. 155 of 2024 regulation 3(1)–(2) requires a data-controller licence for a person who decides the purposes/means, data categories or individuals from whom data is collected, or obtains commercial benefit. The listed exemptions in regulation 8 are narrow and do not obviously cover an event organiser. MUSITU must establish the actual controller legal person, licence status and tier before processing live child data. Regulation 10(2) requires notification of processing activities and intended international transfers/sharing. The confirmed Supabase database is hosted in London, UK; the Act sections 28–29 require an adequacy/exception analysis for cross-border transfers. The location of Cloudflare, OAuth and email subprocessors must also be verified from contracts and configuration. Regulation 10(5) requires guardian consent and reasonable verification, regular DPIAs and privacy by design/default. Regulation 12 makes DPO appointment and written notification mandatory for a licensed controller; regulations 13–14 prescribe qualification/certification and functions. Do not treat the Safeguarding Lead appointment as a substitute for the DPO appointment.

**Current status: NO-GO for real child data** until licence/controller identity, DPO and DP2 notification, processing and international-transfer notifications, processor agreements and transfer analysis are documented. No regulator filing or legal clearance is claimed.

## Authority and release status

The owner-approved internal MUSITU review process remains the release authority. External legal review is not a mandatory engineering gate contrary to the owner's decision. Outstanding statutory questions must be surfaced accurately and resolved or explicitly accepted by the owner before real child data is collected. No statement of legal compliance is made by this document or by passing technical tests.
