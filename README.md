# Bruz Digital Client Portal

A private workspace where Bruz Digital's clients see progress and approve work.

**Status: Stage 1, foundation. No sign-in, database or real features yet. Not deployed; production deployment is locked.**

## Documents

[Product](PRD.md) · [Architecture](ARCHITECTURE.md) · [Design](DESIGN.md) · [Security](SECURITY.md) · [Roadmap](ROADMAP.md) · [Decisions](DECISIONS.md) · [Agent rules](AGENTS.md)

## Local setup

Needed: Node 22.12+ (24 preferred), npm, and Microsoft Edge for browser tests (or set `PLAYWRIGHT_CHANNEL`). Docker Desktop is needed from Stage 2.

```powershell
npm ci --ignore-scripts
Copy-Item .env.example .env.local
npm run dev
```

Open <http://localhost:3000/dev/design>. AI, GitHub and email settings can stay blank.

| Command | Does |
|---|---|
| `npm run check` | Types, lint, formatting, unit tests |
| `npm run test:e2e` | Builds, then runs browser and accessibility tests |
| `npm run format` | Fixes formatting |

## Limitations

Only design previews exist. The first build needs internet access to fetch the font. GitHub, DeepSeek and email stay on fixtures and local adapters until separately authorised.
