# Bruz Digital Client Portal

A private workspace where Bruz Digital's clients see progress and approve work.

**Status: Stage 9, notifications (test inbox only; no real email or DeepSeek request has ever been sent). Quality and security checks come in Stage 10. Not deployed; production deployment is locked.**

## Documents

[Product](PRD.md) · [Architecture](ARCHITECTURE.md) · [Design](DESIGN.md) · [Security](SECURITY.md) · [Roadmap](ROADMAP.md) · [Decisions](DECISIONS.md) · [Agent rules](AGENTS.md)

## Local setup

Needed: Node 22.12+ (24 preferred), npm, and Microsoft Edge for browser tests (or set `PLAYWRIGHT_CHANNEL`). Docker Desktop must be running; the first `db:start` downloads a few gigabytes.

```powershell
npm ci --ignore-scripts
npm run db:start
npm run db:reset
npm run db:env
npm run admin:invite -- you@example.com "Your Name"
npm run dev
```

Open the printed invitation link to create your admin account; you'll need an authenticator app. Emails are caught at <http://localhost:54324> and never sent. Design previews are at <http://localhost:3000/dev/design>.

After pulling new changes, run `npx supabase migration up` to update the database and keep your data. `db:reset` **erases the local database**, so run it only for first setup or to start over. AI, GitHub and email settings can stay blank.

To try AI drafts without a real AI, set `AI_PROVIDER=pretend` in `.env.local` and restart. Nothing leaves your computer.

| Command | Does |
|---|---|
| `npm run check` | Types, lint, formatting, unit tests |
| `npm run test:e2e` | Builds, then runs browser and accessibility tests |
| `npm run db:test` | Database access tests |
| `npm run jobs` | Runs waiting background jobs on the running local portal |
| `npm run github:demo -- owner/name` | Sends made-up GitHub activity to the running local portal |
| `npm run db:env` | Fills in any missing local settings |
| `npm run db:stop` | Stops the local database, keeping its data |
| `npm run format` | Fixes formatting |

## Limitations

**Use made-up data only:** the local database uses well-known passwords and can be reached from your network. The first build needs internet access to fetch the font. GitHub, DeepSeek and email stay on fixtures and local adapters until separately authorised.
