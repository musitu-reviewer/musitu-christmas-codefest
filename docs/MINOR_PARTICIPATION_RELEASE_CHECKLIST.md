# Minor participation release checklist

**Scope:** staging implementation and internal owner review. This checklist does not open registration or authorise production.

| Control | Required evidence | Current status |
|---|---|---|
| Eligibility policy | 18+ independent; 13–17 verified guardian consent + assent; under-13 blocked | Implementation in progress |
| Document versions | Consent, privacy notice and assent versions stored with timestamp | Implementation in progress |
| Guardian contact | Single-use expiring token; hash stored; token replay blocked | Implementation in progress |
| Guardianship review | Human independent check; email alone cannot approve | Implementation in progress |
| Guardian withdrawal | Secure withdrawal and eligibility revocation | Implementation in progress |
| Optional publicity | Photo, video and marketing separate, unchecked and withdrawable | Implementation in progress |
| Private records | RLS enabled/forced; no participant table access | Implementation in progress |
| Server-side rules | Age, verified consent and assent enforced inside registration RPC | Implementation in progress |
| Teams | Every minor checked individually at admission/change | Central eligibility helper; team feature not yet present |
| Safeguarding | Lead/deputy assigned, adult communications supervised, reporting channel monitored | Role assignment and training outstanding |
| Prize handling | Guardian-visible verification, delivery and records | Procedure documented; prize design/actual prizes unconfirmed |
| Incident response | Restricted register, immediate escalation, DP3/notification procedure | Procedure documented; live drill outstanding |
| DPIA | Child-data risks, controls, residual risks and review date recorded | Internal review draft required/underway |
| Processor inventory | Supabase, Cloudflare, OAuth providers, email service, regions/contracts | Owner verification outstanding |
| Zimbabwe regulatory assessment | Controller licence, DPO, processing/transfer notices, breach reporting | Questions documented; owner assessment outstanding |
| Retention | Deletion/anonymisation by 12 July 2027 or documented narrow exception | Policy retained; automated job not yet evidenced |
| Staging backup | Encrypted archive, checksum and isolated restore rehearsal | Previously verified; refresh before any future schema change |
| RLS testing | anon, participant A/B, service_role and privileged admin test | Automated tests pending |
| UI/accessibility | Android, keyboard, screen reader, zoom, mobile and OAuth regression | Staging manual retest outstanding |
| Registration remains closed | DB value and app behaviour confirm false | Must remain false throughout |

## Hard staging boundaries

- Only `musitu-reviewer/musitu-christmas-codefest` and Supabase ref `xsafidbgrjkkxwzddysc` are in scope.
- Do not modify production candidate `aljommjuvlpohowpmuuh), production authentication, production website or production secrets.
- No actual guardian or child records. Use synthetic test identities only.
- `registration_open = false` at every stage.
- Merge only after CI, tests, branch review and staging-only deployment targets are verified. Otherwise retain a review-ready pull request.
