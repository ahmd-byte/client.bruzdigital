# Roadmap

One stage at a time. Each ends with the quality gates in [AGENTS.md](AGENTS.md) and a report. **Production deployment is locked.**

| Stage | Depends on | Done when |
|---|---|---|
| 0 Research and preparation | – | Founder approves the plan. **Done 2026-12-11** |
| 1 Foundation: app, tooling, tokens, layouts | 0, D2, D6 | Typecheck, lint, unit and one E2E test run green; token page reviewed at 3 widths. **Done 2026-12-11** |
| 2 Database and auth | 1, Docker | Migrations rebuild from zero; tenant isolation, invitation and MFA tests pass. **Done 2026-12-11** |
| 3 Admin: clients, team, invitations, audit | 2 | Scenario A passes, including the client's short business profile. **Done 2026-12-11** |
| 4 Projects, milestones, tasks | 3 | Scenario B passes; progress rule tests pass. **Done 2026-12-11** |
| 5 Client workspace | 4 | Client E2E passes at 360 px; axe clean; design review logged. **Done 2026-12-11** |
| 6 GitHub, fixtures only | 4 | Forged, duplicate and unknown webhook tests pass. **Done 2026-12-11** |
| 7 DeepSeek, mocked | 6, D3 | Scenario C passes; invalid-output, timeout and injection tests pass. **Done 2026-12-11**; D3 still decides whether real use may start |
| 8 Review centre and approvals | 5, 7 | Scenario D passes; duplicate publish impossible. **Done 2026-12-11**; the lead's email belongs to Stage 9 |
| 9 Notifications | 8, D5 | Routing, dedupe and retry tests pass; no real email sent. **Done 2026-12-11**; D5 still decides whether clients get an email |
| 10 Quality and security | 1–9 | Scenarios A–G pass; no open critical or high findings. **Done 2026-12-11**, apart from making the repository private (D1), which is the founder's |
| 11 Deployment preparation only | 10 | Runbook, rollback, backup and DNS documents ready. **Stop.** **Done 2026-12-12**: see the [launch guide](docs/launch/README.md). Not deployed |

Tenant-isolation tests start at Stage 2 and grow with every table; they are not left to Stage 10. Stages 5 and 6 can overlap. Deliverable approvals do not need AI, so that half of Stage 8 can move earlier if Stage 7 is delayed.

## Running cost estimate (nothing purchased)

**Current decision: free tiers only (ADR-016).** The table below is what the paid setup would cost if that changes.

USD per month at list prices on 2026-12-11, for about 10 active projects.

| Item | Pilot | Note |
|---|---|---|
| Vercel Pro | 20 | Per paid seat. Hobby is for non-commercial use only. Netlify Free is the $0 choice (ADR-038) |
| Supabase Pro | 25 | Free tier pauses after a week idle; add about 10 for staging |
| Resend | 0 | Free tier: 3,000 emails a month, 100 a day |
| DeepSeek | Under 5 | 440 calls, 4k in and 1.5k out each: about 1.30 on flash at peak price, doubled for retries |
| GitHub App | 0 | |
| **Total** | **About 50** | Excluding domain, taxes and legal review |
