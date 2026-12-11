# Backup and recovery

Supabase's free plan keeps **no backups**. These are the only copy.

| | |
|---|---|
| How often | Every Friday, and before every release |
| Could be lost | Up to a week of changes |
| Time to recover | About two hours, if Supabase and Netlify are working |
| Keep | The last 4 weekly and 3 monthly; delete older ones |
| Where | An **encrypted** drive (BitLocker), plus a second copy elsewhere. Not GitHub; not an unprotected OneDrive folder |
| Who | *To be named before launch* |

Backups hold clients' information and scrambled passwords. Treat them like the portal itself.

## Setting up, once

Make a file called `.env.backup` in this folder. It is never committed.

```
BACKUP_DB_URL=postgresql://postgres.<project-ref>:<password>@<session pooler host>:5432/postgres
BACKUP_SUPABASE_URL=https://<project-ref>.supabase.co
BACKUP_SECRET_KEY=sb_secret_...
```

Copy the database address from Supabase's **Connect → Session pooler**. If the password has symbols, they must be [percent-encoded](https://developer.mozilla.org/en-US/docs/Glossary/Percent-encoding).

## Making a backup

With Docker Desktop running and `npm run db:start` done:

```powershell
npm run backup -- "D:\Portal backups"
```

It saves all data, accounts and files, with fingerprints to show if anything changes. It must say *Saved*, with no files missing. To practise on this computer's database, add `--local`.

**Not included:** Supabase and Netlify settings (they are in these guides), secrets (in the password manager), and who is signed in (everyone signs in again).

## Recovering

Into a **new** project, so that the damaged one stays as evidence.

1. Open the backup's `manifest.json`, and check out the commit named under `git`.
2. Make a project with steps 2 and 3 of [launch day](launch-day.md).
3. Make `.env.restore`, like `.env.backup` but with names starting `RESTORE_` and the new project's values.
4. Run this. It refuses a project that already has people in it.

   ```powershell
   npm run restore -- "D:\Portal backups\portal-2026-12-18T..."
   ```

   It must say *Restored. Every table matches*.
5. Put the new project's values in Netlify, redeploy, and redo step 5 of launch day.
6. Delete `.env.restore`. Check that a client and a member of staff can sign in.

If authenticator codes are refused after recovery, a super admin removes that person's authenticator in Supabase (**Authentication → Users**) and they set it up again.

## Practise

Recover into a spare project before launch and then every three months. A backup nobody has restored is only a hope.
