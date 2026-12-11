# Going back

Anyone may stop the portal in an emergency. Write down the time and what was seen.

## A bad release

In Netlify: **Deploys**, pick the last good one, **Publish deploy**. It takes about a minute and costs nothing. The database is not touched.

This works because migrations only add things, so the previous version still runs. If a release ever has to break that rule, its notes must say so in advance.

## A bad database change

Never undo by hand.

1. If the portal still works: write a new migration that fixes it, test it locally, and release it.
2. If data is damaged: stop the portal (below), then [recover from the backup](backup.md) into a new project. **Everything since that backup is lost**, so prefer option 1.

## Emergency switches

| Trouble | Do this |
|---|---|
| Someone's account is stolen | Portal → Team or Clients → **Suspend**. It works at their next click |
| Clients may be seeing each other's data | **Stop the portal**, then the [incident steps](../../SECURITY.md#7-incidents) |
| Wrong emails going out | Netlify: `EMAIL_DELIVERY_ENABLED` to `false`, `EMAIL_PROVIDER` to `console`, redeploy |
| AI misbehaving or costing too much | Portal → the project → AI drafts off. For all: `AI_PROVIDER` blank, redeploy |
| Jobs running wild | SQL editor: `select cron.unschedule('portal-jobs');` |
| A secret has leaked | Replace it (below) first; investigate second |

**Stop the portal:** in Netlify, disable the site. Clients see a plain error. Data stays safe.

## Replacing a secret

| Secret | Where |
|---|---|
| `SUPABASE_SECRET_KEY` | Supabase: make a new key. Netlify: change it, redeploy. Then delete the old key |
| `JOB_RUNNER_SECRET` | Netlify, redeploy. Then in SQL: `select vault.update_secret(id, '<new>') from vault.secrets where name = 'job_runner_secret';` |
| `GITHUB_WEBHOOK_SECRET` | Netlify, redeploy, then GitHub |
| `RESEND_API_KEY` | Resend: new key. Netlify and Supabase SMTP. Then delete the old one |
| Database password | Supabase, then `.env.backup` |
