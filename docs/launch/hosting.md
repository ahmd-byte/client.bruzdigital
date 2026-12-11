# Hosting and settings

## Recommendation

**Netlify Free + Supabase Free + Resend Free: $0 a month.** Waiting for the founder's decision.

| | Cost a month | Fits? |
|---|---|---|
| **Netlify Free** | $0 | Yes. Netlify says it is [for commercial projects too](https://www.netlify.com/blog/introducing-netlify-free-plan) |
| Vercel Hobby | $0 | **No.** [Its terms](https://vercel.com/legal/terms) allow personal or non-commercial use only |
| Vercel Pro | $20 a seat | Yes, and can run in Singapore |
| Cloudflare Workers Free | $0 | Doubtful: small size and processing limits, and gaps in support for this version of Next.js |

## What free means

| Limit | What happens | What we do |
|---|---|---|
| Netlify: [300 credits a month](https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/how-credits-work/), then **the site goes offline** until the next month. No surprise bill | A release costs 15, so about 20 releases if nothing else were used | Release rarely; keep automatic publishing off; look at usage weekly |
| Netlify: the [choice of region](https://docs.netlify.com/build/functions/optional-configuration/) is listed for paid plans | The portal would run in Ohio, USA, far from Malaysia | Put the database in Ohio as well (below), and measure |
| Supabase: [pauses after a quiet week](https://supabase.com/docs/guides/platform/free-project-pausing) | The portal stops until someone presses Resume | The job runner calls every 5 minutes, which should count as use, though Supabase does not promise it |
| Supabase: **no backups** | Lost data stays lost | [Weekly backups](backup.md) by hand |
| Supabase: 500 MB database, 1 GB files | No new data | Enough for a pilot; check monthly |
| Resend: [100 emails a day, 3,000 a month](https://resend.com/docs/knowledge-base/account-quotas-and-limits) | Later emails fail, and are retried | Enough for a pilot |

**Expected Netlify use, estimated:** jobs every 5 minutes about 15 credits, four releases 60, pilot traffic about 30. That leaves more than half.

## Two decisions that cannot be changed later

1. **Database region.** A page asks the database several questions, so the portal and database should be neighbours. On Netlify Free that means **US East (Ohio)**. If Netlify Pro or Vercel Pro is chosen, use Singapore for both. Changing later means moving to a new project. Either way data leaves Malaysia, so include it in the legal review.
2. **Private repository.** Make it private first (D1). Netlify lists private repositories owned by an *organisation* as paid. Ours belongs to a personal account, which should be fine; confirm when connecting.

## Settings

Keep real values in a password manager. To check them, put them in `.env.launch` (never committed), run `npm run preflight -- .env.launch`, then delete the file.

| Name | Secret? | Value |
|---|---|---|
| `APP_ENV` | | `production` |
| `NEXT_PUBLIC_APP_URL` | | `https://client.bruzdigital.com` |
| `NEXT_PUBLIC_SUPABASE_URL` | | From Supabase, API settings |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | | Starts `sb_publishable_` |
| `SUPABASE_SECRET_KEY` | **Yes** | Starts `sb_secret_`. Can read everything |
| `JOB_RUNNER_SECRET` | **Yes** | New, 64 random characters |
| `GITHUB_WEBHOOK_SECRET` | **Yes** | New, 64 random characters. Blank leaves GitHub off |
| `EMAIL_PROVIDER` | | `console` at first; `resend` when email is approved |
| `EMAIL_DELIVERY_ENABLED` | | `false` at first; `true` when email is approved |
| `EMAIL_FROM_ADDRESS` | | Such as `portal@notices.bruzdigital.com` |
| `RESEND_API_KEY` | **Yes** | Sending only, limited to that domain |
| `AI_PROVIDER` | | Blank. `deepseek` only after decision D3 |

To make a secret:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

The portal refuses to run if a required value is missing. On Netlify, give secrets to the **Production** context only and mark them secret; switch **deploy previews and branch deploys off**, so unfinished work never meets real data.

## Where it could hurt later

- Sign-in limits count attempts per email and per visitor address. Confirm on the real host that a visitor cannot invent their address (checklist).
- Supabase also limits sign-ins by address, and sees only the host's. Busy mornings could be refused at about 15 authenticator codes a minute.
- Our 4 MB file limit fits only just under Netlify's, about 4.5 MB. Test the largest file on the real host.
