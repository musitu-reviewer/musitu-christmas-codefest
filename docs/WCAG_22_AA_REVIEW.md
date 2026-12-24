# Independent WCAG 2.2 AA accessibility review package

Status: prepared for an independent reviewer; **conformance has not been established**.
Target: MUSITU Christmas Codefest 2026/27.
Repository: https://github.com/musitu-reviewer/musitu-christmas-codefest
Review target commit: 9b602463f9058f29fd84c9e88a24f66a3346ac3a3d43af1feb5b05490acc0610
Standard: WCAG 2.2 Level AA, including applicable Level A criteria.
Review environment: staging, with keyboard, screen-reader and mobile assistive-technology testing.

## Pages and journeys in scope

Public home, tracks, programme, rules, FAQ, privacy, terms, code of conduct, sign-in/registration, participant dashboard, profile, team invitations and management, submission form, organiser area, validation/errors, confirmation messages and withdrawal flows.

The registration-only release candidate must be reviewed independently before registration activation. Team and submission journeys must be re-reviewed when their separate PRs are proposed.

## Required methods and assistive technology

- Automated axe-core or equivalent scan on every page and state; retain machine-readable reports.
- Manual expert review against every applicable WCAG 2.2 A/AA success criterion.
- Keyboard-only operation, visible focus, focus order, focus not obscured, skip navigation and no keyboard traps.
- Screen readers: NVDA with Firefox or Chrome on Windows; VoiceOver with Safari on iOS/macOS (or documented equivalent if unavailable).
- Mobile: real Android device with TalkBack; test 320 CSS px viewport and 200%/400% zoom/reflow.
- High contrast/forced-colors, reduced motion, text spacing overrides and browser zoom.
- Form labels, instructions, required fields, error identification/suggestions, status messages and authentication error recovery.
- Contrast for text, non-text controls, focus indicators and graphical objects.
- Accessible authentication: passwordless/OAuth controls, no cognitive-function test, accessible OTP/link workflow, consistent help.
- Touch target size/spacing and pointer alternatives under WCAG 2.2.

## Minimum evidence per criterion

Record criterion ID and level, page/component/state, pass/fail/not-applicable, test method, browser/OS/AT versions, steps, screenshot or recording where appropriate, impact, and remediation reference. A scanner score alone is not evidence of conformance.

## Required deliverables

1. Independent audit report with evaluator identity, date, exact commit SHA and tested environment.
2. Criterion-by-criterion conformance matrix for WCAG 2.2 A/AA.
3. Reproducible defects with severity/user impact, steps and evidence.
4. Remediation recommendations and retest results against the fixed commit.
5. Explicit limitations, untested states and any residual barriers.

## Release gate

Registration remains disabled until:
- [ ] All applicable WCAG 2.2 A/AA criteria have been evaluated.
- [ ] No known blocker or critical accessibility barrier remains in registration, authentication, consent, or support paths.
- [ ] All findings have been fixed or explicitly assessed with a documented alternative and organiser decision; legal obligations are not waived by this checklist.
- [ ] Independent retest verifies each fix on the release candidate.
- [ ] The signed final report and evidence are attached to the release PR.
- [ ] Organiser records acceptance.

## Current known limitations

The existing automated browser suite checks basic contrast, labels, keyboard skip link and responsive layouts. This is not a complete WCAG 2.2 AA audit. Screen-reader, real-device TalkBack/VoiceOver, zoom/reflow, forced-colors, target-size, focus-obscured, accessible-authentication and full error-state checks remain outstanding.

## Safety and privacy

Use synthetic participant data and dedicated staging accounts. Do not access production personal data. Record only the minimum evidence needed and redact tokens, email addresses and session identifiers from screenshots and logs.
