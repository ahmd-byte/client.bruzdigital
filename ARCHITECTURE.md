# Architecture

Status: **Stage 0 proposal.** Reasons and alternatives: [DECISIONS.md](DECISIONS.md). Threats: [SECURITY.md](SECURITY.md).

## 1. Overview

One modular Next.js application and one Postgres database. No microservices.

```mermaid
flowchart LR
  B[Browser] --> N[Next.js app]
  N -->|user session, RLS applies| P[(Supabase Postgres)]
  N --> S[Private storage]
  G[GitHub App] -->|signed webhook| W[Webhook route]
  W -->|store event, queue job| P
  C[Scheduler] -->|secret| J[Job runner route]
  J --> P
  J --> D[DeepSeek]
  J --> E[Email provider]
```

Page loads never call GitHub, DeepSeek or the email provider.

## 2. Versions

Checked against npm on 2026-12-11. Installed versions are pinned in `package.json`.

| Package | Line | Note |
|---|---|---|
| Node | 24 LTS | Machine has 22.22.3, which satisfies every package below; move before production |
| next / react | 16.5 / 19.3 | `proxy.ts` replaces the deprecated `middleware.ts` |
| typescript | **6.0.x** | 7.0 is out, but `eslint-config-next` and `typescript-eslint` require `<6.1` |
| tailwindcss / shadcn | 4.3 / 4.24 | Radix primitives, styled here (ADR-015) |
| @supabase/supabase-js / ssr | 2.120 / 0.12 | Publishable and secret keys; `getClaims()` on the server |
| supabase (CLI) | 3.6 | Local stack needs Docker on Windows |
| zod | 4.6 | |
| vitest / playwright / @axe-core/playwright | 5.1 / 1.66 / 4.14 | |

Not adopted: TanStack Table, React Hook Form, Storybook, Sentry (ADR-009).

## 3. Code layout

```
src/
  app/(auth)/  app/admin/  app/client/  app/api/{webhooks/github,jobs/run}/
  features/<module>/   ui, server actions, service, queries, schemas
  lib/                 ai, github, email, jobs, supabase, permissions, audit, env
  components/          ui (shadcn) and shared
  proxy.ts             session refresh only; never the sole access check
supabase/migrations/  supabase/tests/  supabase/seed.sql
tests/{unit,integration,e2e}/
```

Call direction: **page or action → service → query**. A service checks permission, validates with Zod, and runs the business rule. Only `lib/` talks to external systems. Features do not import each other's internals.

## 4. Identity and access

- Supabase Auth with email and password. Public sign-up disabled.
- Permission facts live in tables, **not in JWT claims**, so suspension and role changes apply on the next request instead of at token expiry.
- RLS helpers live in a non-exposed `private` schema as `security definer` functions with an empty `search_path`: `is_staff()` and `is_super_admin()` (both require `aal2`), `my_organisation_id()` (requires an active member and an active organisation), `project_role(project_id)`, `can_see_project(project_id)` and `can_edit_project(project_id)` (lead or super admin, and nothing archived).
- Server actions use the **user's** session, so RLS applies. The secret key is confined to the callers in SECURITY §5.

**RLS filters rows, not columns.** Since the publishable key is public, a client can query any readable row in full. Internal data therefore lives in separate staff-only tables (`client_internal_notes`, `project_repositories`, `tasks`), and clients get team members through a function returning name, title and avatar only.

**Invitations:** 256-bit random token, only its SHA-256 hash stored, 7-day expiry. Opening the link shows a page; only a POST consumes it, because mail scanners follow links. Acceptance is one conditional update, so a token works once. Resending revokes the previous token.

**Lifecycle:** *invited* – no access. *active* – normal. *suspended* – signed in but sees only a notice; background work for the organisation pauses. *archived* – no access, records kept, projects read-only to staff.

## 5. Data model

```mermaid
erDiagram
  profiles ||--o| staff_members : is
  profiles ||--o{ client_memberships : has
  client_organisations ||--o{ client_memberships : has
  client_organisations ||--o{ client_internal_notes : has
  client_organisations ||--o{ invitations : has
  client_organisations ||--o{ projects : owns
  projects ||--o{ project_members : staffed_by
  staff_members ||--o{ project_members : joins
  projects ||--o{ milestones : has
  milestones ||--o{ milestone_members : assigned
  milestones ||--o{ tasks : has
  project_templates ||--o{ project_template_milestones : has
  projects ||--o{ project_repositories : connects
  project_repositories ||--o{ github_events : receives
  projects ||--o{ ai_generation_runs : has
  ai_generation_runs ||--o| ai_update_drafts : yields
  ai_update_drafts ||--o{ ai_draft_revisions : edited_as
  ai_update_drafts ||--o| progress_updates : published_as
  projects ||--o{ progress_updates : has
  projects ||--o{ deliverables : has
  deliverables ||--o{ deliverable_versions : has
  deliverable_versions ||--o| approval_decisions : decided_by
  deliverable_versions ||--o{ attachments : has
  profiles ||--o{ notifications : receives
```

Also: `notification_preferences`, `email_deliveries`, `processing_jobs`, `audit_logs`.

Changes from the brief's list: `staff_roles` became `staff_members`; `approval_requests` merged into `deliverable_versions`, since each version has exactly one review; `client_internal_notes`, `milestone_members` and `ai_draft_revisions` added.

| Table | Key rules |
|---|---|
| client_organisations | status check; no internal fields |
| client_memberships | one organisation per account; `can_approve`; status |
| invitations | unique token hash; expires, accepted, revoked timestamps; target organisation or staff role |
| projects | `organisation_id`; status; unique (id, organisation_id); fully client-readable, so no internal columns |
| project_ai_settings | on or off (default **off**), and how often; a super admin changes it, staff on the project read it |
| project_members | unique (project, staff); role lead or member; **partial unique index: one lead per project** |
| milestones | weight and completion 0–100; display order; `client_visible`; status |
| tasks | staff only |
| github_events | unique `delivery_id`; minimised payload only |
| ai_generation_runs | one request for a draft: status, what the AI was shown, unique input hash |
| ai_calls | each request to the AI: model, tokens, money reserved and spent; super admin reads |
| ai_update_drafts | raw validated output, immutable; status |
| progress_updates | `withdrawn_at` hides it from the client but keeps it; every edit audited. The form supplies the ID, so pressing Publish twice adds one. `publish_draft` locks the draft, so it publishes at most once |
| ai_draft_revisions | append-only; the words as saved or published, and who edited them. The AI's own words stay in the draft |
| deliverable_versions | unique (deliverable, version); review status; fixed once sent |
| attachments | up to 5 per version, 4 MB each; stored under a generated path, downloaded through `/files/[id]` |
| approval_decisions | unique (version); append-only; feedback required for changes requested |
| notifications | unique `dedupe_key`; own rows only |
| email_deliveries | one per notification; status and a short error, never words or addresses |
| notification_preferences | the kinds of email a member of staff does not want |
| processing_jobs | unique `idempotency_key`; attempts, `run_after`, `locked_until` |
| audit_logs | append-only; update and delete revoked |

**Conventions:** UUID keys, `timestamptz` in UTC, `created_at`/`updated_at`, text status with check constraints, every foreign key indexed, `archived_at` instead of deletion. Exceptions that are really deleted: templates, project types, tasks, and milestones with no tasks (audited).

**Tenant integrity:** every client-visible table carries `organisation_id` with a composite foreign key `(project_id, organisation_id)`. A row cannot point at another tenant's project even if application code is wrong.

## 6. Business rules

**Progress** = `SUM(weight × completion) / 100`, computed in SQL and never stored or set by AI. Weights may be incomplete during *planning*; leaving *planning* requires them to total 100. Edits after that are saved as a whole set in one transaction. The database rounds it down, so 100% always means finished. No milestones shows "Planning". Progress is separate from status and deployment.

**Project status transitions:**

| From | To |
|---|---|
| planning | in_progress, on_hold |
| in_progress | awaiting_client, under_review, on_hold, completed |
| awaiting_client | in_progress, under_review, on_hold |
| under_review | in_progress, awaiting_client, on_hold, completed |
| on_hold | planning, in_progress |
| completed | maintenance; in_progress (super admin only) |
| maintenance | in_progress, completed |

Project lead or super admin may make the rest. Archiving is a separate flag, super admin only.

**Draft lifecycle:** pending_review → approved → published; or rejected, superseded, failed. *Approve and publish* is one database function that locks the draft, checks permission, inserts the update, creates notifications and writes the audit entry in one transaction.

**Review lifecycle:** draft → submitted → approved or changes_requested. A newer version marks an undecided one superseded.

## 7. Background jobs

`processing_jobs` in Postgres; workers claim with `FOR UPDATE SKIP LOCKED` and a lease. Failures retry with exponential backoff and jitter, up to 5 attempts, then *dead*, shown under Integrations and reported to super admins once a day for each kind. `POST /api/jobs/run` is protected by `JOB_RUNNER_SECRET`. Locally it is called by `npm run jobs`; in production the scheduler is Supabase Cron (`pg_cron`), set up in [launch day](docs/launch/launch-day.md), avoiding Vercel Cron, which is once-daily on Hobby and now labelled legacy.

Jobs: `github.process`, `ai.draft`, `email.send`, `milestone.overdue_scan`, `summary.daily`, `summary.weekly`.

## 8. GitHub

1. Verify HMAC-SHA256 over the **raw body** in constant time; cap body size.
2. Accept only allow-listed event types and connected, monitored repositories and branches.
3. Insert once per `X-GitHub-Delivery` and per body (duplicate = 200, no work), queue a job, return 202 well inside GitHub's 10-second limit. GitHub does not retry failed deliveries; redeliver those by hand from the App's settings.
4. Store only what is needed: commit subject lines, PR and issue titles, state, timestamps. No diffs, file contents, author emails or URLs.

A commit or merged PR is evidence of activity, never of completion or deployment.

*Permission note:* push events are expected to need Contents read, which technically allows reading source. The app never mints a token: webhook payloads are enough. *Confirmed at Stage 6:* read access to Contents, Issues, Pull requests and Deployments. Make the App private, installable only on our own account.

The job redacts each line, withholds any that may hold a secret, saves it to `github_activity` (staff only), and empties the stored event. A repository serves one project. Nothing is taken for suspended clients or archived projects, and what arrives meanwhile is not recovered.

## 9. AI

`lib/ai` exposes `generate` behind a provider interface. `AI_PROVIDER` is blank (off), `pretend` (made-up drafts, refused in staging and production) or `deepseek`; DeepSeek uses its OpenAI-compatible endpoint through `fetch`, no SDK.

| Fact (DeepSeek docs, 2026-12-11) | Design consequence |
|---|---|
| Models are `deepseek-flash` and `deepseek-v4-pro` | Set by environment; start with flash, use pro only if review shows it helps |
| JSON mode guarantees JSON, **not a schema**, and can return blank | Zod validation; at most 2 repair attempts; then *failed* and manual path |
| Thinking is on by default | Disabled for summaries to control cost and latency |
| Peak pricing doubles 01:00–04:00 and 06:00–10:00 UTC on weekdays | Daily summary at 18:30 Malaysia time (10:30 UTC) |
| Supports tools and web search | **Never enabled.** Text in, JSON out |
| `user_id` isolates cache | Send a random opaque per-organisation ID |

Pipeline: opt-in check → budget check → evidence package → redaction → generate → schema check → evidence-ID check → quality review → draft → notify lead. Evidence IDs not in the package cause rejection. Evidence is delimited as data; since the model has no tools and cannot publish, a successful injection yields at worst a bad draft for a person to reject.

The job records each step: a problem that may pass, such as a timeout, returns the job to the queue; any other ends the run with a reason staff can read. `lib/ai/brief.ts` builds everything the AI sees. If the quality review fails, the draft is kept with a warning. `publish_draft` publishes and closes a draft in one transaction. `queue_due_drafts` runs with the job runner and asks for automatic drafts only where there is new activity.

Spending is reserved against `AI_DAILY_BUDGET_USD` before each call. There is no fallback to another provider.

## 10. Notifications

A domain event writes rows in the same transaction. Clients get `notifications` only. Staff get `notifications` plus an `email_deliveries` row. Client email is limited to invitation, recovery and security, sent by Auth or the invitation service. Emails carry a short line and a portal link. In development and tests every email goes to the local test inbox; elsewhere nothing is sent unless `EMAIL_DELIVERY_ENABLED` is on, and then through Resend by `fetch`. Links are never logged.

Database triggers write the rows, so no page can forget to. `private.notify` skips whoever did the thing, uses a unique key so an event tells a person once, and replaces unread news about the same thing. Row security hides a notice as soon as its reader loses the project. `email.send` jobs check again, just before sending, that the person is still staff, still on the project and still wants it. `queue_due_notices` runs with the job runner to find overdue milestones and answers due within two days.

| Event | Recipients |
|---|---|
| Approval or change request | Project lead and team members on the deliverable |
| Draft awaiting review | Project lead |
| Task assigned, or put on a project | That person |
| Overdue milestone | Lead and super admins, once per milestone per due date |
| Integration or AI failure | Super admins |

## 11. Caching and scale

Authenticated pages are dynamic and never enter a shared cache. Only non-tenant data (templates, project types) may be cached. Assumed ceiling for this design: about 100 clients, 300 projects, 50 staff. First limits likely reached: job throughput from one-minute scheduling, then audit table growth (partition or prune). Client and project lists show 50 at a time.

Measured on 2026-12-11 against the production build on the development computer, imitating a slow phone on 4G: client pages showed their main content in 0.6–0.7 s (target 2.5 s), with 167 KB of JavaScript. A real host adds its own delay, so measure again there.
