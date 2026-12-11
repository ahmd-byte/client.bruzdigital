# Product Requirements — Bruz Digital Client Portal

Status: **Stage 0 draft, awaiting founder approval.** Technical design: [ARCHITECTURE.md](ARCHITECTURE.md). Open decisions: [DECISIONS.md](DECISIONS.md).

## 1. Vision

Bruz Digital wants to be the technology department for businesses that do not have one. The portal is where a client experiences that: a personal workspace, not a project management tool.

A client who logs in should know, within about ten seconds:

1. what Bruz Digital is building;
2. what is done;
3. what is happening now;
4. what comes next;
5. whether something is needed from them;
6. who is responsible.

**Success signals** (baselines to be set in pilot): clients stop asking for status outside the portal; approvals are answered before their due date; every AI-assisted update is reviewed by a person before publication.

## 2. Personas

| Persona | Situation | Needs |
|---|---|---|
| Client owner | Non-technical, on a phone, short visits | Plain status; one obvious action when needed |
| Project lead | Several projects at once | Publish accurate updates quickly; see what is stuck |
| Team member | Building the work | Task list; submit progress without extra admin |
| Super admin | Runs the company | Onboarding, staffing, exceptions, audit trail |

## 3. Scope

**In (MVP):** invitation-only auth; admin workspace; client workspace; clients; team; assignments; projects; milestones and internal tasks; GitHub integration; DeepSeek drafts; human approval of AI drafts; client timeline; deliverable approvals; structured feedback; client in-app notifications; staff email notifications; roles; audit log; tenant isolation.

**Out (no UI, navigation or placeholders):** client messaging or live chat; WhatsApp; Telegram; document management centre; quotations; invoices; payments; accounting; financial management; automated billing; public registration; client AI concierge; business impact analytics; ERP.

## 4. Roles

"Project lead" and "team member" are held **per project**, so one person can lead one project and contribute to another (ADR-005).

| Capability | Super admin | Project lead (assigned) | Team member (assigned) | Client (own organisation) |
|---|:-:|:-:|:-:|:-:|
| Manage clients, staff, invitations, settings | Yes | – | – | – |
| View audit log | Yes | – | – | – |
| Create or archive project, set lead | Yes | – | – | – |
| Edit project, milestones, project team | Yes | Yes | – | – |
| Manage tasks | Yes | Yes | Own tasks | – |
| Connect repositories | Yes | – | – | – |
| Generate a draft | Yes | Yes | Yes | – |
| Edit, approve, publish or reject a draft | Yes | Yes | – | – |
| Prepare a deliverable | Yes | Yes | Yes | – |
| Submit deliverable to client | Yes | Yes | – | – |
| View published updates and visible milestones | Yes | Yes | Yes | Yes |
| Approve deliverable or request changes | – | – | – | Approvers only |

Staff never decide an approval on a client's behalf.

## 5. User journeys

- **Onboarding:** admin creates client → invitation email → client opens link and presses *Activate* → sets password → short profile, skippable except name → workspace.
- **Progress:** evidence (GitHub or a manual note) → AI draft → lead edits → publishes → client sees the update and an in-app notification. The manual path skips AI entirely.
- **Approval:** lead submits version 1 → client requests changes with a reason → staff notified → version 2 → client approves. Version 1 and its decision stay in history.

## 6. Functional requirements and acceptance

| ID | Requirement | Accepted when |
|---|---|---|
| F1 | Invitation-only access | No sign-up path exists; an expired, used or revoked link is refused; opening a link by itself consumes nothing |
| F2 | Admin MFA | A super admin without a verified second factor reads no admin data, including by direct API call |
| F3 | Client lifecycle: invited, active, suspended, archived | A suspended or archived user loses access on their next request; history is retained |
| F4 | Project statuses | Only transitions in ARCHITECTURE §6 are accepted, and each is audited |
| F5 | Weighted progress | 10/100, 20/100, 40/50, 20/0, 10/0 gives 50%; a project with no milestones shows "Planning", not 0% |
| F6 | Templates | Copied into a project at creation; later template edits never change that project |
| F7 | Internal tasks | A client cannot read tasks through UI, URL or API |
| F8 | GitHub ingestion | Invalid signature refused; a repeated delivery is processed once; unknown repository is ignored |
| F9 | AI drafting | Output that fails the schema is never saved as a draft; every claim cites supplied evidence; no activity means no draft |
| F10 | Review centre | Original output preserved next to edits; double-clicking *Publish* creates one update |
| F11 | AI opt-in | A project with external AI disabled never makes an AI request |
| F12 | Deliverable review | *Request changes* requires a reason; decisions are immutable; a new version starts a new review |
| F13 | Client notifications | Read/unread, mark all read, deep links; no routine email |
| F14 | Staff email | Routed by responsibility, deduplicated, retried, respecting preferences |
| F15 | Audit log | Listed actions recorded; no application role can edit or delete entries |
| F16 | Attachments | Private; allow-listed types, size-limited; reached only by expiring signed URL |

## 7. Non-functional requirements

- **Isolation:** enforced independently by database and server. Any cross-tenant read is a release blocker.
- **Accessibility:** WCAG 2.2 AA target; all client tasks usable at 360 px width and by keyboard.
- **Performance:** client overview LCP under 2.5 s on mid-range mobile over 4G (p75, production).
- **Degradation:** the portal works fully with GitHub, AI or email switched off.
- **Time:** stored in UTC, shown in Asia/Kuala_Lumpur.
- **Language:** English UI for MVP.

## 8. Product risk raised with the founder

Routine client notifications are portal-only, so a client who does not log in **never learns an approval is waiting**. This could stall projects and undercuts the aim of removing follow-ups. The brief is kept as approved; the alternative is in DECISIONS.md (D5).
