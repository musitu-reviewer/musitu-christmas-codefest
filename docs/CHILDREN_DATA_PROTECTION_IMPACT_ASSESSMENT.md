# Children’s Data Protection Impact Assessment (DPIA)

**Version:** internal engineering assessment v1 — 25 December 2026  
**Owner:** MUSITU (proposed controller)  
**Purpose:** identify and reduce risks from processing information about participants aged 13–17. This is an internal assessment, not a legal opinion, regulator approval or certification.

## 1. Processing overview

MUSITU Christmas Codefest is an online build event. The approved eligibility policy admits adults aged 18+ independently and 13–17-year-olds only after individual parent/legal-guardian consent has been contact-verified and independently reviewed by a human, followed by participant assent. Under-13s are excluded from the ordinary Google/GitHub route. No under-13 route is designed.

Purpose: age/eligibility validation, guardian authorisation, participant assent, safe event administration, safeguarding, prize administration and optional publicity only where separately authorised.

## 2. Data and systems

| Data | Purpose | Proposed location/access |
|---|---|---|
| Participant OAuth email and account ID | Bind the participant's own account to the consent record | Supabase Auth / private database functions |
| Date of birth | Calculate age at registration and establish the 13–17 band | Private schema only; not profiles or public API responses |
| Guardian name/email/optional phone/relationship | Contact and review guardian authority | Private schema; restricted reviewer access |
| Consent/assent document versions and timestamps | Evidence affirmative choices | Private records and immutable state-change audit |
| Contact token hash and expiry | Prove email control and prevent replay | Private token table; plaintext token only in short-lived delivery link |
| Verification method/reviewer/outcome | Evidence separate human review | Restricted audit only; no ID image by default |
| Separate publicity choices | Honour optional photo/video/marketing permission | Private record; false by default |
| Incident evidence | Safeguarding and response | Separate restricted incident register; not participant profile |

Services identified from the current architecture: Supabase (London, UK), Cloudflare Pages, Google OAuth, GitHub OAuth and a transactional email processor if enabled. Exact processor legal entities, sub-processors, countries, retention, DPAs and transfer mechanisms must be verified from current contracts and account configuration. Do not assume hosting region alone resolves transfer obligations.

## 3. Necessity and proportionality

The guardian's contact and relationship declaration are needed to initiate and review consent. Full DOB is needed to compute age accurately; it is kept private and not exposed in profiles. An email verification link is a modest contact control but not sufficient guardianship evidence. A manual independent review is required before status becomes verified. Government ID images and biometrics are excluded by default because they create materially greater risk and are not currently justified. Publicity data is optional and separate.

Consider minimising retention further after eligibility has been established, but do not delete the underlying evidence while it is needed to demonstrate consent or meet a documented legal requirement.

## 4. Risks and controls

| Risk | Inherent impact | Mitigation | Residual risk |
|---|---|---|---|
| Child data exposed through REST/profile | High | Private schema; RLS enabled and forced; no anon/auth table grants; SECURITY DEFINER functions with fixed search path; explicit wrappers; no DOB/guardian fields in dashboard response | Medium pending penetration/RLS tests |
| False guardian / non-parent consent | High | Email proof is separate; human review through independent callback or suitable trusted route; reviewer/method/timestamp recorded; disputed cases paused | Medium; remote identity cannot be perfect without intrusive checks |
| Token theft/replay | High | High-entropy random token, hash-only storage, expiry, single-use locked consumption, TLS, no logs, rate limit | Low–medium pending code and runtime tests |
| Participant self-approval | High | Review function not exposed to participant roles; owner/reviewer workflow only; database registration checks verified status | Low–medium pending grants tests |
| Guardian withdrawal not propagated | High | State-change event, eligibility revocation and profile suspension in one transaction | Low–medium pending transaction tests |
| Over-collection / public exposure | High | No documents by default; optional permissions separate; private schema; minimal audit metadata | Medium pending privacy tests |
| Unsafe adult-to-child contact | High | Official channels, two-adult/guardian-visible rule, training, designated lead and restricted reports | Medium until role appointment/training |
| Prize-related exploitation or pressure | High | Guardian-visible prize process; no publicity condition; restricted data; no informal financial credential collection | Medium until real prize rules finalized |
| Cross-border unlawful transfer | High | Processor inventory, transfer assessment and POTRAZ notifications where required; record regions/DPAs; restrict nonessential processors | High until owner regulatory assessment |
| Misuse by privileged operator | High | Least privilege, private schema, audit, restricted secrets, no general admin access, reviewer conflict checks | Medium |
| Incident under-reporting/delay | High | Restricted response playbook; clear 24h/72h statutory timelines to assess; record incidents and notifications | Medium until live incident drill and assigned roles |

## 5. Automated decision-making / human oversight

The system may perform mechanical age calculations and enforce a verified-consent gate. It must not automatically determine that an adult is a guardian or reject a guardianship claim solely by algorithm. The guardian must personally affirm authority, participation consent and privacy-notice acknowledgement through the time-limited guardian email link; the participant can only initiate a request and supply contact details. A human reviewer then decides whether authority is sufficiently established. Any automated decision affecting a child's rights or participation must be reviewed against S.I. 155 of 2024 regulation 10(5)(f) before use.

## 6. International and regulatory considerations

S.I. 155 of 2024 regulations 3–4 address data-controller licensing; regulation 10(2) requires notifications including intended transfers/sharing outside Zimbabwe; regulation 10(5) requires guardian consent, reasonable verification, regular child-data DPIAs and privacy by design/default; regulation 12 requires a DPO appointment and written notification; regulations 16–17 cover security and breach reporting. Regulation 17 includes a 24-hour report to the Authority after awareness of a personal-data breach and a 72-hour communication requirement for a breach likely to create a high risk to individuals.

Supabase's project region is London, UK. Determine Zimbabwe transfer notification requirements before live child-data collection. Assess whether UK GDPR or EU GDPR applies based on the event's targeting, establishment, offering of services or monitoring, not merely by observing that a database region is in the UK. Assess U.S. COPPA only if the service is directed to U.S. children under 13 or the operator has actual knowledge in a covered context; this event excludes under-13 participation and must not create a child signup pathway.

Questions for internal MUSITU review:
- controller legal-person identity and current POTRAZ data-controller licence (S.I. 155/2024 regs 3–6); the ordinary event-organiser activity does not appear to fit the narrow personal/household, law-enforcement, journalistic, historical or archival exemptions in reg 8;
- DPO appointment is a mandatory controller duty under reg 12, with approved qualification/certification under reg 13 and DP2 notification; this is not an optional 'if required' item;
- all processing-activity notifications and foreign-transfer notices;
- written processor agreements, sub-processors, region and access controls; the confirmed London Supabase region creates an international processing/transfer issue that must be mapped and notified to POTRAZ before child-data collection;
- basis/authority for parental consent and handling disputed guardianship;
- children's rights request handling and guardian representative process;
- retention deadlines and any prize/safeguarding/legal exceptions;
- breach reporting and communications; and
- whether the public Code of Conduct needs regulatory filing/approval.

## 7. Residual risks / action register

| Action | Owner role | Evidence to close |
|---|---|---|
| Name Safeguarding Lead and deputy | Event owner | Restricted role register, acceptance and availability |
| Confirm data controller licence / exemption | Privacy owner | Documented current POTRAZ status and rationale |
| Appoint and notify a qualified/certified DPO | Event owner | Signed appointment, qualification/certification evidence and POTRAZ DP2 notification receipt |
| Assess and make processing/transfer notifications | Privacy owner | Submission receipts / written rationale |
| Verify provider DPAs and cross-border mechanisms | Privacy owner | Processor register and signed terms |
| Confirm legal retention exceptions | Privacy owner | Approved schedule |
| Run synthetic abuse and incident drills | Safeguarding Lead | Dated restricted test report |
| Verify deletion job and test recovery | Engineering | Automated test and deletion evidence |
| Review DPIA regularly and when processing changes | Privacy owner | Dated review history |

## 8. Regulatory determination and release decision (25 December 2026)

**Current determination: NO-GO for live child-data processing.** S.I. 155 of 2024 regulation 3 requires a controller licence for persons deciding the purposes/means or data collected, subject to limited exemptions. The Codefest controller is expected to determine those matters and the listed exemptions do not obviously apply; obtain and verify the controller licence and correct tier before live processing. Regulation 10(2) requires notification of processing activities and intended transfers/sharing outside Zimbabwe. Regulation 10(5) specifically requires guardian consent, reasonable efforts to verify it, regular child-data DPIAs, privacy by design/default, and prohibits automated decisions affecting children's rights. Regulations 12–14 require appointment, written notification and appropriate qualifications/certification for a DPO. These are statutory controls, not optional engineering enhancements. The Act's sections 28–29 govern transfers outside Zimbabwe; adequacy and any permitted exception must be assessed for each recipient/country. The London Supabase region is confirmed, but the full data-flow map and contractual/subprocessor locations are not yet evidenced. No transfer approval, notification, licence or DPO filing is claimed.

**Release conditions:** no real participant/guardian data until the controller identity/licence, DPO appointment and DP2 filing, processing and international-transfer notifications, processor agreements and transfer assessment, and the operational child-data controls are evidenced. The DPO and Safeguarding Lead are distinct responsibilities unless a qualified and conflict-free person is formally assigned both and capacity is demonstrated.

## 9. Conclusion

The proposed architecture materially reduces routine exposure by separating guardian details and DOB from public participant profiles, restricting privileged operations and requiring manual guardianship review. Residual regulatory and operational risks remain, especially cross-border processing notifications, controller/DPO status, assignment of safeguarding roles, processor contracts and final retention design. This DPIA is an internal working assessment; it does not state that the system is legally compliant or that any regulator filing has been made.

## Primary sources

- [POTRAZ, S.I. 155 of 2024](https://www.potraz.gov.zw/wp-content/uploads/2025/02/sI-155-of-2024-Cyber-and-Data-Protection-Normal_240913_1250178.pdf) (regulations 3–4, 10, 12–14, 16–17).
- [POTRAZ / Veritas, Implementation Guideline on Processing Children's Personal Information](https://www.veritaszim.net/node/7801).
- [POTRAZ, Cyber and Data Protection Act [Chapter 12:07]](https://www.potraz.gov.zw/).
