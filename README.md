<div align="center">

<img src="src/app/icon.svg" width="72" alt="">

# Bruz Digital Client Portal

**We build tech. You build business.**

One private place where clients see how their project is going and approve the work.

![Status: not deployed](https://img.shields.io/badge/status-not_deployed-F49A38)
![Next.js 16](https://img.shields.io/badge/Next.js-16-10243A)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-163B8C)
![Supabase](https://img.shields.io/badge/Supabase-Postgres-1B6E45)
![Accessibility target: WCAG 2.2 AA](https://img.shields.io/badge/accessibility_target-WCAG_2.2_AA-0B6F78)

[**Try it**](#try-it) · [What it does](#what-it-does) · [How it works](#how-it-works) · [Commands](#commands) · [Documents](#documents)

<br>

<img src="docs/images/client-home.png" alt="A client's overview: a homepage design waiting for approval, project progress at 55%, and the latest updates" width="860">

<sub>Every name in these pictures is made up.</sub>

</div>

## What it does

A client signs in and sees, in plain words, what is done, what is happening now, what comes next and whether anyone is waiting for them.

| For clients | For the Bruz Digital team |
|---|---|
| Follow progress on a simple milestone line | Plan projects, milestones and internal tasks |
| Read updates written in plain language | Publish updates, with AI drafts that a person must approve |
| Approve work or ask for changes | Send work for approval and keep every version |
| Get notices in the portal | Choose which emails to receive |
| See who is working on their project | Invite people, control access and read the audit log |

<table>
  <tr>
    <td width="70%" valign="top"><img src="docs/images/admin-project.png" alt="The team's view of a project: milestones, weights and due dates"></td>
    <td width="30%" valign="top"><img src="docs/images/client-phone.png" alt="The client's overview on a phone"></td>
  </tr>
  <tr>
    <td align="center"><sub>The team's view</sub></td>
    <td align="center"><sub>The client's view on a phone</sub></td>
  </tr>
</table>

## Try it

**You need** [Node](https://nodejs.org) 22.12 or newer and [Docker Desktop](https://www.docker.com/products/docker-desktop/), open and running. The first start downloads a few gigabytes.

**1. Set up, once.** `db:reset` erases this project's local database, so don't repeat it later.

```powershell
npm ci --ignore-scripts
npm run db:start
npm run db:reset
npm run db:env
npm run demo
```

**2. Start the portal.**

```powershell
npm run dev
```

**3. Open <http://localhost:3000/dev>.** Copy a demo email and password, then press **Open sign-in**.

| Sign in as | Then try |
|---|---|
| **The client** | Press **Review** on the overview, then **Approve** or **Ask for changes** |
| **Bruz Digital** | Open **Projects**, then *Demo: online bakery shop*. Sign-in also asks for the 6-digit code shown on the page |

To switch between them, go back to `/dev` and press **Sign out**. These people exist only on your computer.

## How it works

```mermaid
flowchart LR
  C([Client]) --> P[Portal<br/>Next.js]
  T([Team]) --> P
  G[GitHub] -->|signed events| P
  P --> D[(Supabase<br/>Postgres)]
  J[Background jobs] <--> D
  J -.->|off by default| A[AI drafts]
  J -.->|off by default| M[Staff email]
```

- **Kept apart.** The database itself decides who may read each row, so one client cannot see another's work.
- **Invitation only.** Nobody can register. Staff also need an authenticator app.
- **People decide.** AI only writes drafts. Nothing reaches a client until someone publishes it.

## Commands

| Command | Does |
|---|---|
| `npm run dev` | Starts the portal |
| `npm run demo` | Makes the demo people and project, or repairs their sign-ins |
| `npm run db:start` / `db:stop` | Starts or stops the local database, keeping its data |
| `npm run check` | Types, lint, formatting and unit tests |
| `npm run test:e2e` | Browser and accessibility tests. Needs Microsoft Edge, or set `PLAYWRIGHT_CHANNEL` |
| `npm run db:test` | Database access tests |
| `npm run backup -- "D:\Backups" --local` | Saves the local data; see [backup](docs/launch/backup.md) |
| `npm run jobs` | Runs waiting background jobs |
| `npm run github:demo -- owner/name` | Sends made-up GitHub activity |
| `npm run admin:invite -- you@example.com "Your Name"` | Invites a real first admin |

<details>
<summary>More for developers</summary>

- After pulling changes, run `npx supabase migration up`. It updates the database and keeps your data.
- To try AI drafts, set `AI_PROVIDER=pretend` in `.env.local` and restart. Nothing leaves your computer.
- Emails are caught at <http://localhost:54324> and never sent.
- **Use made-up data only.** The local database uses well-known passwords and can be reached from your network.
- The first build needs internet access to fetch the font.

</details>

## Status

All 11 stages are built and tested. **It is not deployed, and production deployment is locked.** No real email or AI request has ever been sent. What launching would take is in the [launch guide](docs/launch/README.md).

## Documents

[Product](PRD.md) · [Architecture](ARCHITECTURE.md) · [Design](DESIGN.md) · [Security](SECURITY.md) · [Roadmap](ROADMAP.md) · [Decisions](DECISIONS.md) · [Agent rules](AGENTS.md)
