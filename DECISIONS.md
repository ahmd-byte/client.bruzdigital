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

**Answered 2026-12-11:** the Stage 0 plan is approved, including D2 (moved to `C:\dev\client.bruzdigital`) and D6. D4 (second factor for all staff) was built as recommended, with no objection raised. D1, D3, D5 and D7 are open.

## Records

Status: ADR-001 to ADR-011 **approved** with the Stage 0 plan on 2026-12-11. ADR-012 onward are routine engineering decisions.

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

**ADR-012 — Impeccable as text only.** D6 said no hook or telemetry. Review showed its launcher downloads a native binary and reports usage by default, so only its written guidance is vendored. *Trade-off:* no automatic slop detector; design review is by eye and axe.

**ADR-013 — ESLint 9.** npm resolved 9.39, which is no longer supported upstream, because the Next lint config's plugins do not all accept 10. *Trade-off:* development tool only; revisit with Next updates.

**ADR-014 — Nonce-based CSP, every page dynamic.** *Why:* strongest script protection, and authenticated pages are dynamic anyway. *Trade-off:* no static prerendering.

**ADR-015 — Radix primitives with our own styling instead of the shadcn CLI.** shadcn components are copied-in Radix wrappers; ours follow the same pattern without its default look. *Trade-off:* each new component is added by hand.

**ADR-016 — Free tiers only.** *Founder decision, 2026-12-11.* Use Supabase (local now, Free plan later), Resend Free, and no paid service. AI stays off; updates are written by hand until the founder approves paid use. *Alternative considered:* Google Sheets as the database, rejected because it cannot isolate clients, has no transactions and has no sign-in. *Trade-off:* Supabase Free pauses after a week idle and has no daily backups, so a free backup is required before launch. Hosting is undecided: Vercel Hobby is understood to be non-commercial.

**ADR-017 — Sign-in runs on the server with our own attempt limits.** *Why:* keeps session cookies unreadable to page scripts. *Trade-off:* Supabase sees one address for everyone, so limits are counted in our database using the secret key (10 tries per email and 100 per address in 15 minutes). Someone could lock a known email out for 15 minutes.

**ADR-018 — One account, one client organisation.** *Why:* simplest rule that meets the brief. *Trade-off:* a person working for two clients needs two email addresses.

**ADR-019 — Next.js may not edit AGENTS.md.** Its dev server adds agent instructions by default; switched off in `next.config.ts`. *Trade-off:* upgrade reminders must be checked by hand.

**ADR-020 — Invitation links are shown to the admin.** *Why:* free, and works before email is connected. *Trade-off:* the admin must send the link safely. Revisit in Stage 9.

**ADR-021 — A milestone's status and percentage cannot disagree.** Completed is always 100% and not started is always 0%; the database enforces it. *Trade-off:* reopening a finished milestone means setting a new percentage.

**ADR-022 — Team members add tasks only for themselves.** *Why:* the brief lets members manage their own tasks. *Trade-off:* only a lead can give a task to someone else.

**ADR-023 — Published updates can be corrected or taken back, never deleted.** *Why:* mistakes happen, and clients rely on these words. Every change is audited. *Trade-off:* the client is not told that an update changed.

**ADR-024 — No Octokit.** *Why:* we only receive webhooks; checking a signature takes a few lines of Node's own crypto, and the app never calls GitHub. *Trade-off:* revisit if we ever need GitHub's API.

**ADR-025 — Suspected secrets are withheld whole.** *Why:* a missed key is worse than a lost line. *Trade-off:* an innocent line is sometimes hidden.

**ADR-026 — A pretend AI for development and tests.** *Why:* the whole path can be tried without cost, a key or data leaving the computer. *Trade-off:* it says nothing about how well DeepSeek writes; that needs an authorised trial.

**ADR-027 — A failed draft is not repaired by code.** *Why:* an answer that breaks the rules is asked for again at most twice, without repeating the bad answer, so an attack in it goes no further. *Trade-off:* some nearly good drafts are lost; the manual path remains.

**ADR-028 — Doubtful claims warn, they do not block.** *Why:* numbers or "live" may be true; the lead knows. Secrets, links and invented evidence do block. *Trade-off:* it relies on people reading the warnings.

**ADR-029 — An answer is final for its version.** *Why:* the record of what was agreed must hold. A change of mind is dealt with by a new version. *Trade-off:* a mistaken answer cannot be undone.

**ADR-030 — Files are downloaded, not shown.** *Why:* an uploaded file never runs inside the portal. *Trade-off:* no thumbnails; the preview link covers most needs.

**ADR-031 — Work is sent only if someone can answer.** *Why:* otherwise it waits forever. *Trade-off:* a super admin must first let someone at the client approve.

**ADR-032 — No email packages.** *Why:* one request to Resend and seven short messages do not need the `resend` or `react-email` packages planned earlier. *Trade-off:* a designed email template would need one.

**ADR-033 — Triggers write notifications.** *Why:* every path that changes something is covered, and the notice commits with the change or not at all. *Trade-off:* the logic is in SQL.

**ADR-034 — Inactivity is judged by a cookie in our own proxy.** *Why:* Supabase's own limit may need a paid plan, and the proxy already sees every page. It is renewed only when a page is opened, because renewing it after a form makes Next.js reload the page and lose the form's answer. *Trade-off:* someone holding copied cookies could forge it.

**ADR-035 — Working copies are deleted on a timetable.** *Why:* data we no longer hold cannot leak. *Trade-off:* old AI evidence and email records cannot be looked up; GitHub delivery IDs stay, so old requests cannot be replayed.

**ADR-036 — Migrations grant the server's access themselves.** *Why:* [new Supabase projects no longer give it by default](https://supabase.com/changelog/45329-breaking-change-tables-not-exposed-to-data-and-graphql-api-automatically), so on launch day background jobs would have failed while every local test passed. A test now checks it. *Trade-off:* none found; people's access is unchanged.

**ADR-037 — Backups are made by hand, to the founder's own drive.** *Why:* Supabase's free plan keeps none, and this repository is public, so copies made through GitHub could be seen by anyone. Restoring works only into an empty project, so it cannot overwrite live data. *Trade-off:* up to a week of changes could be lost, and someone must remember.

**ADR-038 — Netlify Free is recommended for hosting; the founder decides.** *Why:* it allows business use at no cost, and Vercel's free plan does not. *Trade-off:* it runs in the USA, and stops for the rest of the month if its allowance is used up. See [hosting](docs/launch/hosting.md).

**ADR-039 — Client pages look softer than admin pages.** *Why:* the founder wanted a more Apple-like feel, and clients visit briefly while staff work in the portal all day. *Trade-off:* two looks to keep up; they share colours, type and components, and differ in a few values set in one place.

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

Skills were assessed from their READMEs; at Stage 1 the adopted skills' text and Impeccable's launcher were reviewed and the skills vendored in `.claude/skills` (ADR-012). All listed repositories exist and none is archived.
