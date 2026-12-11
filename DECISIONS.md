# Decisions

## Founder decisions needed

| ID | Question | Recommendation | Needed by |
|---|---|---|---|
| D1 | The GitHub repository is **public**. Make it private? | Yes, before pushing these documents | Before next push |
| D2 | Working folder is inside OneDrive. Move it? | Yes, to `C:\dev\client.bruzdigital`; syncing `node_modules` is slow and can lock files | Stage 1 |
| D3 | DeepSeek stores personal data in China. May client project data be sent? | Off by default; enable per project after the client agrees | Stage 7 |
| D4 | Require MFA for all staff, not only super admins? | Yes; leads and members also see client data | Stage 2 |
| D5 | Clients get no email when an approval is waiting. Keep? | Allow one email per approval request. Current design follows the brief | Stage 9 |
| D6 | Install Impeccable and the Vercel skills? | Yes, project-only, reviewed first, without hook or telemetry | Stage 1 |
| D7 | Initial team names and titles | Confirm; no accounts or emails created meanwhile | Pilot |

Stage 1 is unblocked once the plan is approved and D2 and D6 are answered. Stage 2 also needs Docker Desktop running.

## Records

Status of all: **Proposed**.

**ADR-001 — Modular monolith.** One Next.js app and one database. *Alternative:* separate API or workers. *Why:* small team, shared transactions. *Trade-off:* jobs share the app's runtime limits.

**ADR-002 — Keep the existing repository name.** `client.bruzdigital`, not the brief's `bruzdigital-client-portal`. *Why:* already exists and is connected. *Trade-off:* none.

**ADR-003 — Supabase publishable and secret keys.** Instead of the brief's anon and service_role names. *Why:* Supabase deprecates those in early 2027. *Trade-off:* differs from older tutorials.

**ADR-004 — TypeScript 6.0, not 7.** *Why:* Next's lint config and typescript-eslint require below 6.1. *Trade-off:* revisit when they support 7.

**ADR-005 — Lead and member are project roles.** Global role is only super admin or staff. *Alternative:* four global roles. *Why:* people lead one project and contribute to another. *Trade-off:* permission checks need the project. All four brief roles and their powers are preserved.

**ADR-006 — Permissions from tables, not JWT claims.** *Why:* immediate suspension. *Trade-off:* a lookup per query, mitigated by indexed helpers.

**ADR-007 — Postgres job table.** *Alternatives:* Inngest, QStash, pgmq. *Why:* transactional with data, no new vendor, testable locally. *Trade-off:* we own retry code.

**ADR-008 — Internal data in separate tables.** *Why:* RLS cannot hide columns. *Alternatives:* views, column grants; easier to get wrong. *Trade-off:* a few extra tables.

**ADR-009 — Dependencies left out.** TanStack Table (simple server-paged tables), React Hook Form (native forms with server actions and Zod), Storybook (small component set), Sentry (external service; decide before production), OpenAI SDK (one endpoint, `fetch` is enough).

**ADR-010 — External AI off by default per project.** The brief asks for an opt-out; this is an opt-in. *Why:* data residency and consent. *Trade-off:* one extra switch at setup.

**ADR-011 — Merge approval_requests into deliverable_versions.** *Why:* always one-to-one. *Trade-off:* a future multi-reviewer flow would split it again.

## Repository and skill assessment (2026-12-11)

| Repository | Licence | Verdict |
|---|---|---|
| pbakaus/impeccable | Apache-2.0 | **Adopt** skill and detector. Decline its edit hook; a third-party review says telemetry is on by default, so check and disable |
| vercel-labs/agent-skills | MIT per README | **Adopt** `react-best-practices` and `web-design-guidelines` only |
| nextlevelbuilder/ui-ux-pro-max-skill | MIT | Skip: style catalogue would pull against DESIGN.md |
| muris11/anti-ai-slop | MIT | Skip: 17 skills overlapping Impeccable, 12 stars |
| nyrthoughts/anti-slop-design | MIT | Skip: wraps Impeccable, 0 stars |
| next.js, shadcn/ui, tailwindcss, zod, octokit, react-email, vitest | MIT | Adopt as packages |
| supabase, playwright | Apache-2.0 | Adopt |
| lucide | ISC | Adopt |
| axe-core | MPL-2.0 | Adopt, test only |
| pgTAP | Not reported by GitHub; confirm | Adopt through the Supabase local stack, test only |
| storybook, TanStack/table, react-hook-form, sentry | MIT | Not now (ADR-009) |

Skills were assessed from their READMEs; their code has not been reviewed and **nothing has been installed**. All listed repositories exist and none is archived.
