# Launch guide

**Nothing here has been done. Launching needs the founder's explicit approval, step by step.** Researched 2026-12-12; free plans change, so check the linked pages again on the day.

| Guide | For |
|---|---|
| [Hosting and settings](hosting.md) | Where the portal would run, what it costs, every setting |
| [Launch day](launch-day.md) | The steps, in order, including the database |
| [Domain names](dns.md) | The records that make client.bruzdigital.com work |
| [Going back](rollback.md) | Undoing a bad release, and the emergency switches |
| [Backup and recovery](backup.md) | Saving the data and getting it back |
| [Release checklist](checklist.md) | What must be true before anyone is invited |

## What the rehearsal proved

Done on 2026-12-12 on a throwaway database on the development computer, set up with the stricter permissions of new Supabase projects:

- All migrations ran from nothing, and the portal worked on the result.
- A backup was restored into it. Every table matched, files came back and a restored person signed in with their password and authenticator.
- Restoring refused a database that already had people in it, and a backup that had been altered.
- The scheduler ran the waiting jobs with a secret from Supabase Vault.

It also found a fault that would have stopped background jobs on launch day, now fixed (ADR-036).

**Not proved:** anything on the real services. No hosted account exists yet, so Netlify, hosted Supabase, Resend, the domain and real speeds are untested.
