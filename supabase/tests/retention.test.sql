begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

insert into client_organisations (id, name, status) values
  ('00000000-0000-0000-0000-00000000000a', 'Client A', 'active');
insert into projects (id, organisation_id, name, type, status) values
  ('00000000-0000-0000-0000-0000000001aa', '00000000-0000-0000-0000-00000000000a', 'Project A',
   'Other', 'in_progress');

-- AI runs. 1 old, 2 recent, 3 old with its draft still waiting, 4 old and still queued.
insert into ai_generation_runs (id, project_id, status, note, evidence, created_at)
select ('00000000-0000-0000-0000-00000000030' || n)::uuid, '00000000-0000-0000-0000-0000000001aa',
  case n when 4 then 'queued' when 2 then 'failed' else 'drafted' end, 'note', '{"evidence": []}',
  now() - case n when 2 then interval '29 days' else interval '31 days' end
from generate_series(1, 4) n;
insert into ai_update_drafts (run_id, project_id, model, output, status) values
  ('00000000-0000-0000-0000-000000000301', '00000000-0000-0000-0000-0000000001aa', 'm', '{}', 'rejected'),
  ('00000000-0000-0000-0000-000000000303', '00000000-0000-0000-0000-0000000001aa', 'm', '{"a": 1}', 'pending');

-- GitHub events. 1 old and stuck, 2 recent and stuck, 3 old and already processed.
insert into github_events (id, delivery_id, body_hash, project_id, event, items, received_at,
  processed_at)
select ('00000000-0000-0000-0000-00000000040' || n)::uuid, 'd' || n, 'h' || n,
  '00000000-0000-0000-0000-0000000001aa', 'push', case when n < 3 then '[]'::jsonb end,
  now() - case n when 2 then interval '89 days' else interval '91 days' end,
  case n when 3 then now() - interval '91 days' end
from generate_series(1, 3) n;
insert into github_activity (event_id, position, project_id, kind, title, happened_at) values
  ('00000000-0000-0000-0000-000000000403', 1, '00000000-0000-0000-0000-0000000001aa', 'commit',
   'Old work', now() - interval '91 days');

-- Jobs. Finished long ago, finished lately, failed for good long ago, and long waiting.
insert into processing_jobs (kind, idempotency_key, status, finished_at, created_at) values
  ('t', 'tidy-done-old', 'done', now() - interval '91 days', now() - interval '91 days'),
  ('t', 'tidy-done-new', 'done', now() - interval '89 days', now() - interval '89 days'),
  ('t', 'tidy-dead-old', 'dead', now() - interval '91 days', now() - interval '91 days'),
  ('t', 'tidy-waiting', 'queued', null, now() - interval '91 days');

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000c1', 'c1@t.test');
insert into profiles (id, email, full_name) values
  ('00000000-0000-0000-0000-0000000000c1', 'c1@t.test', 'C');
insert into notifications (id, user_id, kind, project_id, title, dedupe_key)
select ('00000000-0000-0000-0000-00000000050' || n)::uuid, '00000000-0000-0000-0000-0000000000c1',
  'draft_ready', '00000000-0000-0000-0000-0000000001aa', 'x', 'tidy' || n
from generate_series(1, 3) n;
insert into email_deliveries (notification_id, status, finished_at) values
  ('00000000-0000-0000-0000-000000000501', 'sent', now() - interval '91 days'),
  ('00000000-0000-0000-0000-000000000502', 'sent', now() - interval '89 days'),
  ('00000000-0000-0000-0000-000000000503', 'queued', null);

create temp table logged as select count(*) as n from audit_logs;
select lives_ok('select tidy_up()', 'tidies');
select lives_ok('select tidy_up()', 'and again');

select results_eq(
  $$ select right(id::text, 1), note is null, evidence is null from ai_generation_runs
     where project_id = '00000000-0000-0000-0000-0000000001aa' order by id $$,
  $$ values ('1', true, true), ('2', false, false), ('3', false, false), ('4', false, false) $$,
  'what the AI was shown goes after 30 days, unless its draft is waiting');
select is((select count(*) from ai_update_drafts
  where project_id = '00000000-0000-0000-0000-0000000001aa'), 2::bigint, 'drafts stay');
select results_eq(
  $$ select right(id::text, 1), items is null, processed_at is not null from github_events
     where project_id = '00000000-0000-0000-0000-0000000001aa' order by id $$,
  $$ values ('1', true, true), ('2', false, false), ('3', true, true) $$,
  'raw events are emptied after 90 days, and still remembered');
select is((select count(*) from github_activity
  where project_id = '00000000-0000-0000-0000-0000000001aa'), 1::bigint, 'activity stays');
select set_eq($$ select idempotency_key from processing_jobs where kind = 't' $$,
  array['tidy-done-new', 'tidy-waiting'], 'finished jobs go after 90 days; waiting ones never do');
select set_eq($$ select right(notification_id::text, 1) from email_deliveries
  where notification_id::text like '00000000-0000-0000-0000-00000000050_' $$,
  array['2', '3'], 'email records go after 90 days');
select is((select count(*) from notifications where dedupe_key like 'tidy_'), 3::bigint,
  'notices stay');
select is((select count(*) from audit_logs), (select n from logged), 'the audit log is untouched');

set local role authenticated;
select throws_ok('select public.tidy_up()', '42501', null, 'people cannot run it');
set local role anon;
select throws_ok('select public.tidy_up()', '42501', null, 'nor can strangers');

select * from finish();
rollback;
