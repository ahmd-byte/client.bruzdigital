# Launch day

Allow two hours, on a quiet morning. Each heading needs its own yes from the founder. Stop at anything unexpected; [going back](rollback.md) is safe at every step until clients are invited.

## 1. Before

- [ ] Every box under *Before launch* in the [checklist](checklist.md).
- [ ] The exact commit is chosen, its tests pass, and it is on `main`.

## 2. Make the database

1. Create a Supabase project on the Free plan, in the region decided in [hosting](hosting.md). Keep the password in the password manager.
2. Choose to expose **only** the `public` schema. Leave automatic exposure of new tables off.
3. Look first, then run:

   ```powershell
   npx supabase login
   ```

   ```powershell
   npx supabase link --project-ref <project-ref>
   ```

   ```powershell
   npx supabase db push --dry-run
   ```

   The dry run must list every file in `supabase/migrations` and nothing else. Then:

   ```powershell
   npx supabase db push
   ```

4. **Never run `supabase config push` or `db reset` against it.** The first would copy settings meant for a development computer; the second erases everything.
5. In Supabase's **Advisors**, the security list must show nothing serious.

Afterwards unlink, so that no later command reaches it by accident:

```powershell
npx supabase unlink
```

## 3. Set up sign-in

By hand, under **Authentication**:

- [ ] Sign-ups and anonymous sign-ins off. Confirm email on
- [ ] Minimum password 12 characters. Authenticator app (TOTP) on
- [ ] Site URL `https://client.bruzdigital.com`, with no other redirect addresses
- [ ] GraphQL off

**Password-reset emails** need our own email service: Supabase's only reaches its own team members, twice an hour, and free projects cannot change its wording. When email is approved, enter Resend under **Emails → SMTP**, and paste [recovery.html](../../supabase/templates/recovery.html) into the reset template. Until then nobody can reset a password by themselves.

## 4. Put the portal online

1. In Netlify, connect the repository and choose `main`. **Lock publishing** straight after the first release, so that a push never goes live by itself.
2. Enter the [settings](hosting.md#settings), check them with `npm run preflight`, and publish.
3. Add the [domain](dns.md).

## 5. Start the background jobs

In Supabase's SQL editor. Run the second line once only.

```sql
create extension if not exists pg_cron;
create extension if not exists pg_net;
select vault.create_secret('<JOB_RUNNER_SECRET>', 'job_runner_secret');

select cron.schedule('portal-jobs', '*/5 * * * *', $$
  select net.http_post(
    url := 'https://client.bruzdigital.com/api/jobs/run',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization',
      'Bearer ' || (select decrypted_secret from vault.decrypted_secrets
        where name = 'job_runner_secret')),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000)
$$);
select cron.schedule('portal-jobs-history', '0 19 * * *',
  $$ delete from cron.job_run_details where end_time < now() - interval '7 days' $$);
```

After five minutes this must show 200:

```sql
select status_code, created from net._http_response order by id desc limit 3;
```

## 6. Let the first admin in

In the SQL editor, with the real email and name. It makes a link that works once, for 7 days.

```sql
begin;
select set_config('request.jwt.claims', '{"role": "service_role"}', true);
with t as materialized (select encode(extensions.gen_random_bytes(32), 'hex') as token)
select 'https://client.bruzdigital.com/invite/' || token as link,
  public.create_invitation('staff', 'you@example.com', 'Your Name',
    encode(extensions.digest(token, 'sha256'), 'hex'),
    null, false, 'super_admin', 'Founder') is not null as made
from t;
commit;
```

Invite a **second** super admin from the portal the same day. If the only one loses their phone, nobody can get in.

## 7. Check, then wait a day

Do *After launch* in the [checklist](checklist.md) with made-up data, archive it, take the first [backup](backup.md), and watch for a day before inviting a real client.

## Later releases

1. Take a [backup](backup.md).
2. Database first, as in step 2. Migrations only ever add; removing something takes two releases, so that the version before still works.
3. Publish, then do the short check: sign in as staff, open a project, sign in as a client.
