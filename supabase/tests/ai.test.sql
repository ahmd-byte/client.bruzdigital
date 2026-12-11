begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

-- Clients A and B; staff: c1 super admin, c2 lead of A's project, c3 member of it, c4 unassigned.
-- Local data would be counted too. Everything here is rolled back at the end.
delete from ai_calls;
delete from project_ai_settings;
insert into auth.users (id, email) select ('00000000-0000-0000-0000-0000000000' || x)::uuid,
  x || '@t.test' from unnest(array['a1', 'c1', 'c2', 'c3', 'c4']) x;
insert into profiles (id, email, full_name)
  select id, email, split_part(email, '@', 1) from auth.users where email like '%@t.test';
insert into client_organisations (id, name, status) values
  ('00000000-0000-0000-0000-00000000000a', 'Client A', 'active'),
  ('00000000-0000-0000-0000-00000000000b', 'Client B', 'active');
insert into client_memberships (user_id, organisation_id) values
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000a');
insert into staff_members (user_id, role) values
  ('00000000-0000-0000-0000-0000000000c1', 'super_admin'),
  ('00000000-0000-0000-0000-0000000000c2', 'staff'),
  ('00000000-0000-0000-0000-0000000000c3', 'staff'),
  ('00000000-0000-0000-0000-0000000000c4', 'staff');
insert into projects (id, organisation_id, name, type, status) values
  ('00000000-0000-0000-0000-0000000001aa', '00000000-0000-0000-0000-00000000000a', 'Project A', 'Other', 'in_progress'),
  ('00000000-0000-0000-0000-0000000001bb', '00000000-0000-0000-0000-00000000000b', 'Project B', 'Other', 'in_progress');
insert into project_members (project_id, user_id, role) values
  ('00000000-0000-0000-0000-0000000001aa', '00000000-0000-0000-0000-0000000000c2', 'lead'),
  ('00000000-0000-0000-0000-0000000001aa', '00000000-0000-0000-0000-0000000000c3', 'member');
insert into milestones (id, project_id, organisation_id, position, name, weight) values
  ('00000000-0000-0000-0000-0000000002bb', '00000000-0000-0000-0000-0000000001bb', '00000000-0000-0000-0000-00000000000b', 1, 'B one', 100);

create schema tests;
create function tests.be(p_user text, p_aal text default 'aal2') returns void
language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object(
    'sub', '00000000-0000-0000-0000-0000000000' || p_user,
    'role', 'authenticated', 'aal', p_aal)::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function tests.a() returns uuid
language sql as $$ select '00000000-0000-0000-0000-0000000001aa'::uuid $$;
create function tests.draft(p_status text) returns uuid language sql as $$
  select id from public.ai_update_drafts where project_id = tests.a() and status = p_status limit 1
$$;
create function tests.publish(p_draft uuid, p_milestone uuid default null) returns uuid
language sql as $$
  select public.publish_draft(p_draft, 'Final', 'Words', p_milestone, null, null, null)
$$;
grant usage on schema tests to authenticated;
grant execute on all functions in schema tests to authenticated;

-- Switching on --------------------------------------------------------------------------------
select tests.be('c2');
select throws_ok($$ select request_draft(tests.a(), null) $$, 'P0001',
  'AI drafts are switched off for this project', 'it is off until switched on');
select throws_ok($$ insert into project_ai_settings (project_id, enabled) values (tests.a(), true) $$,
  '42501', null, 'a lead cannot switch it on');
select tests.be('c1', 'aal1');
select throws_ok($$ insert into project_ai_settings (project_id, enabled) values (tests.a(), true) $$,
  '42501', null, 'nor a super admin without a second factor');
select tests.be('c1');
select lives_ok($$ insert into project_ai_settings (project_id, enabled) values (tests.a(), true) $$,
  'a super admin can');
select tests.be('c2');
select is_empty($$ update project_ai_settings set frequency = 'weekly' returning 1 $$,
  'a lead cannot change it');

-- Asking --------------------------------------------------------------------------------------
select tests.be('c4');
select throws_ok($$ select request_draft(tests.a(), null) $$, '42501', null,
  'unassigned staff cannot ask');
select tests.be('a1', 'aal1');
select throws_ok($$ select request_draft(tests.a(), null) $$, '42501', null, 'nor can a client');
select tests.be('c3');
select lives_ok($$ select request_draft(tests.a(), ' A note ') $$, 'a team member can');
select throws_ok($$ select request_draft(tests.a(), null) $$, 'P0001',
  'A draft is already being written', 'but not twice at once');
select throws_ok($$ select save_draft(gen_random_uuid(), 'm', '{}', '{}') $$, '42501', null,
  'or write one themselves');
select throws_ok($$ insert into ai_update_drafts (run_id, project_id, model, output)
  values (gen_random_uuid(), tests.a(), 'm', '{}') $$, '42501', null, 'by any route');
select throws_ok($$ select start_ai_call(gen_random_uuid(), 'draft', 'm', 0, 1, 1) $$, '42501', null,
  'or spend money');

-- Spending ------------------------------------------------------------------------------------
reset role;
create temp table run as select id, note from ai_generation_runs where project_id = tests.a();
create function tests.call(p_usd numeric, p_concurrent integer) returns text language sql as $$
  select refused from public.start_ai_call((select id from run), 'draft', 'm', p_usd, 1, p_concurrent)
$$;
select is((select note from run), 'A note', 'the note is kept');
select is(tests.call(0.6, 2), null, 'a call within budget is allowed');
select is(tests.call(0.6, 2), 'budget', 'but not past it');
update ai_calls set cost_usd = 0.1, finished_at = now();
select is(tests.call(0.6, 2), null, 'the real cost counts once it is known');
select is(tests.call(0.01, 1), 'busy', 'only so many run at once');
update ai_calls set started_at = now() - interval '2 days';
select is(tests.call(0.9, 2), null, 'each day starts afresh');

-- Reviewing -----------------------------------------------------------------------------------
select is(save_draft((select id from run), 'm', '{"title":"AI"}', '{Check}'), true, 'a draft is saved');
select is(save_draft((select id from run), 'm', '{"title":"AI"}', '{}'), false, 'once');
select throws_ok($$ update ai_update_drafts set output = '{}' where project_id = tests.a() $$,
  '42501', null, 'what the AI wrote cannot be changed, even by the server');
create temp table first as select tests.draft('pending') as id;
grant select on first to authenticated;
select tests.be('a1', 'aal1');
select is_empty('select 1 from ai_update_drafts', 'a client sees no drafts');
select is_empty('select 1 from ai_generation_runs', 'or requests');
select is_empty('select 1 from project_ai_settings', 'or settings');
select is_empty('select 1 from progress_updates', 'and nothing has been published');
select throws_ok('select tests.publish(id) from first', '42501', null, 'and cannot publish one');
select tests.be('c4');
select is_empty('select 1 from ai_update_drafts', 'unassigned staff see none');
select tests.be('c3');
select is((select count(*)::int from ai_update_drafts), 1, 'a team member sees it');
select throws_ok('select tests.publish(id) from first', '42501', null, 'but cannot publish it');
select throws_ok('select reject_draft(id) from first', '42501', null, 'or reject it');
select throws_ok($$ update ai_update_drafts set status = 'published' $$, '42501', null,
  'or change its status');
select is_empty('select 1 from ai_calls', 'or see what it cost');
select tests.be('c2');
select throws_ok($$ select tests.publish(id, '00000000-0000-0000-0000-0000000002bb') from first $$,
  '23503', null, 'a lead cannot publish it about another project''s milestone');
select is((select status from ai_update_drafts), 'pending', 'which leaves it waiting');
select lives_ok('select tests.publish(id) from first', 'a lead publishes it');
select throws_ok('select tests.publish(id) from first', 'P0001', null, 'only once');
select is((select count(*)::int from progress_updates where project_id = tests.a()), 1,
  'so there is one update');
select is((select author_id from progress_updates where project_id = tests.a()),
  '00000000-0000-0000-0000-0000000000c2'::uuid, 'in the name of whoever published it');
select throws_ok($$ insert into progress_updates
    (project_id, organisation_id, title, summary, source_draft_id)
  select tests.a(), '00000000-0000-0000-0000-00000000000a', 'X', 'X', id from first $$,
  '42501', null, 'the link to a draft cannot be forged');
select tests.be('a1', 'aal1');
select results_eq('select title from progress_updates', array['Final'],
  'the client sees the final words');

select tests.be('c2');
select lives_ok($$ select request_draft(tests.a(), null) $$, 'another is asked for');
reset role;
select save_draft(id, 'm', '{}', '{}') from ai_generation_runs
  where status = 'queued' and project_id = tests.a();
select tests.be('c2');
select request_draft(tests.a(), null);
reset role;
select save_draft(id, 'm', '{}', '{}') from ai_generation_runs
  where status = 'queued' and project_id = tests.a();
select bag_eq($$ select status from ai_update_drafts where project_id = tests.a() $$,
  array['published', 'superseded', 'pending'], 'a newer draft replaces one that is waiting');
select tests.be('c2');
select throws_ok($$ select tests.publish(tests.draft('superseded')) $$, 'P0001', null,
  'which cannot then be published');
select is(reject_draft(tests.draft('pending')), true, 'a lead rejects one');
select throws_ok($$ select tests.publish(tests.draft('rejected')) $$, 'P0001', null,
  'which cannot be published either');

-- Giving up -----------------------------------------------------------------------------------
select request_draft(tests.a(), null);
reset role;
update processing_jobs set status = 'dead' where kind = 'ai.draft' and status = 'queued';
select tests.be('c2');
select lives_ok($$ select request_draft(tests.a(), null) $$,
  'a failed attempt does not block the next');

-- Asking by itself ----------------------------------------------------------------------------
reset role;
delete from ai_update_drafts where project_id = tests.a() and status <> 'published';
delete from ai_calls;
delete from ai_generation_runs r where project_id = tests.a()
  and not exists (select 1 from ai_update_drafts d where d.run_id = r.id);
update ai_generation_runs set created_at = '2026-12-01' where project_id = tests.a();
insert into github_events (id, delivery_id, body_hash, project_id, event, processed_at)
  values ('00000000-0000-0000-0000-0000000005aa', 'd', 'h', tests.a(), 'push', '2026-11-30');
insert into github_activity (event_id, position, project_id, kind, title, happened_at)
  values ('00000000-0000-0000-0000-0000000005aa', 1, tests.a(), 'commit', 'x', now());
-- 11 December 2026 is a Friday. 11:00 UTC is 19:00 in Malaysia.
select is(queue_due_drafts('2026-12-11 11:00Z'), 0, 'nothing new means no draft');
update github_events set processed_at = '2026-12-11 03:00Z' where delivery_id = 'd';
select is(queue_due_drafts('2026-12-11 10:29Z'), 0, 'not before the evening');
alter table projects disable trigger check_status;
update projects set status = 'on_hold' where id = tests.a();
select is(queue_due_drafts('2026-12-11 11:00Z'), 0, 'not for paused work');
update projects set status = 'in_progress' where id = tests.a();
update client_organisations set status = 'suspended' where name = 'Client A';
select is(queue_due_drafts('2026-12-11 11:00Z'), 0, 'not for a suspended client');
update client_organisations set status = 'active' where name = 'Client A';
update project_ai_settings set frequency = 'manual';
select is(queue_due_drafts('2026-12-11 11:00Z'), 0, 'not when set to manual');
update project_ai_settings set frequency = 'activity';
select is(queue_due_drafts('2026-12-11 11:00Z'), 0, 'not for a little activity');
update project_ai_settings set frequency = 'weekly';
select is(queue_due_drafts('2026-12-10 11:00Z'), 0, 'weekly is not on a Thursday');
update project_ai_settings set enabled = false;
select is(queue_due_drafts('2026-12-11 11:00Z'), 0, 'never when switched off');
update project_ai_settings set enabled = true;
select is(queue_due_drafts('2026-12-11 11:00Z'), 1, 'weekly on a Friday evening');
select is(queue_due_drafts('2026-12-11 11:05Z'), 0, 'once');

select * from finish();
rollback;
