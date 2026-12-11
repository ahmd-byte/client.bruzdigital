# Security

Status: **design, except** security headers, per-request CSP nonce and startup configuration checks, which are implemented and tested (Stage 1).

## 1. Protecting

Client business information, unpublished work, staff accounts, credentials, and the integrity of approvals and audit history.

## 2. Threat model

| # | Threat | Severity | Control | Test |
|---|---|---|---|---|
| T1 | Client A reads Client B's data | Critical | RLS on every table, composite tenant keys, server checks | Scenario E; pgTAP per table and role |
| T2 | Client reads internal **columns** of a readable row | Critical | Internal data in separate tables; explicit grants | pgTAP column checks |
| T3 | Secret key misuse bypasses RLS | Critical | One server-only module, three allowed callers | Lint rule; bundle scan |
| T4 | Storage URL guessing | High | Private bucket, short signed URLs after an access check | E2E |
| T5 | Invitation theft or replay | High | Hashed single-use token, POST to consume, expiry, revocation | Unit, E2E |
| T6 | Admin account takeover | Critical | TOTP; `aal2` required in RLS | pgTAP with aal1 token |
| T7 | Suspended user keeps a valid token | High | Live status check, not JWT claims | pgTAP |
| T8 | Forged or replayed webhook | High | HMAC on raw body, unique delivery ID | Integration |
| T9 | Prompt injection through commits or issues | High | No model tools, delimited data, schema, human publishing | Adversarial fixtures |
| T10 | Confidential data sent to AI provider | High | Opt-in per project, minimised and redacted evidence | Redaction unit tests |
| T11 | XSS from stored or AI text | High | Rendered as text; no raw HTML; CSP with nonce | E2E |
| T12 | Malicious upload | High | Type and size allow-list with content sniffing, no SVG or HTML, forced download | Integration |
| T13 | Unsafe preview links | Medium | `https:` only, `noopener noreferrer`, never fetched by the server (no SSRF) | Unit |
| T14 | CSRF | Medium | Server Action origin checks; SameSite cookies; secrets on API routes | Integration |
| T15 | Credential stuffing | High | Auth rate limits, generic errors | Manual |
| T16 | Supply chain | Medium | Lockfile, `npm ci`, audit, reviewed install scripts | CI |
| T17 | **Public repository exposes design or secrets** | High | Make private; secret scanning | Founder action D1 |

## 3. Access rules

The role matrix is in [PRD.md](PRD.md) §4. Deny by default: RLS is enabled in the same migration that creates a table, and a test fails if any exposed table lacks it.

## 4. Sessions

HTTP-only, Secure, SameSite=Lax cookies; proposed 8-hour inactivity limit for staff and 7 days for clients. Identity is verified on the server on every request. The proxy is never the only check. Suspension, password change or role reduction revokes sessions.

## 5. Secrets

Server-only, validated at startup, never logged. Production refuses to start if a required secret is missing. The Supabase secret key may be used only by invitation acceptance, webhook ingestion and the job runner. Any suspected leak means rotate first, investigate second. Committed secrets are treated as leaked even if later removed.

## 6. AI and privacy

DeepSeek's privacy policy says personal data is stored in the **People's Republic of China**, and its platform terms make Bruz Digital responsible for having the rights to what it submits. Therefore:

- External AI is **off by default** for each project; a super admin enables it after the client agrees (decision D3).
- Never sent: source, diffs, files, credentials, emails, phone numbers, personal names, internal notes, other clients' data.
- Redaction removes keys, tokens, emails, phone numbers, URLs and IPs, and fails closed on suspected secrets.

Malaysia's PDPA was amended in stages during 2025, covering processor security duties, breach notification, data protection officers and cross-border transfer ([Baker McKenzie](https://insightplus.bakermckenzie.com/bm/data-technology/malaysia-personal-data-protection-amendment-act-2024-to-come-into-force), [Mayer Brown](https://www.mayerbrown.com/en/insights/publications/2025/07/from-legislative-reform-to-practical-guidance-key-amendments-to-malaysias-pdpa-and-the-launch-of-cross-border-transfer-guidelines)). **Legal review is required before production**: transfer basis for DeepSeek, Supabase, Vercel and Resend; breach thresholds; whether a DPO is needed; privacy notice. These controls are not a claim of compliance.

**Proposed retention, for legal review:** raw GitHub events 90 days; AI run inputs 30 days; email logs 90 days; audit logs 2 years; archived clients 2 years and then review.

## 7. Incidents

Contain (suspend account, revoke sessions, rotate keys, disable integration) → preserve logs → assess affected clients → notify as law requires → write up. An incident contact must be named before production.

## 8. Testing

pgTAP for each table and role; two-tenant E2E; webhook forgery; injection fixtures; `npm audit`; secret scan. No client data before these pass.
