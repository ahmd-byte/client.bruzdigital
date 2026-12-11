begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

-- Clients A and B; staff: c1 super admin, c2 lead of A's project, c4 unassigned.
-- Anything already waiting locally would be picked up too. Rolled back at the end.
delete from processing_jobs;
-- These tests are about the queue itself; notifications.test.sql covers what else joins it.
alter table project_members disable trigger notify;
alter table processing_jobs disable trigger notify;
insert into auth.users (id, email) select ('00000000-0000-0000-0000-0000000000' || x)::uuid,
  x || '@t.test' from unnest(array['a1', 'c1', 'c2', 'c4']) x;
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
  ('00000000-0000-0000-0000-0000000000c4', 'staff');
insert into projects (id, organisation_id, name, type) values
  ('00000000-0000-0000-0000-0000000001aa', '00000000-0000-0000-0000-00000000000a', 'Project A', 'Other'),
  ('00000000-0000-0000-0000-0000000001bb', '00000000-0000-0000-0000-00000000000b', 'Project B', 'Other');
insert into project_members (project_id, user_id, role) values
  ('00000000-0000-0000-0000-0000000001aa', '00000000-0000-0000-0000-0000000000c2', 'lead');

create schema tests;
create function tests.be(p_user text, p_aal text default 'aal2') returns void
language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object(
    'sub', '00000000-0000-0000-0000-0000000000' || p_user,
    'role', 'authenticated', 'aal', p_aal)::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function tests.connect(p_project text, p_name text) returns void language sql as $$
  insert into public.project_repositories (project_id, full_name)
  values (('00000000-0000-0000-0000-0000000001' || p_project)::uuid, p_name)
$$;
create function tests.event(p_id text, p_repo text, p_github bigint, p_branch text default 'main',
  p_items jsonb default '[{"kind":"commit","title":"Hi","branch":"main","at":"2026-12-01T00:00:00Z"}]')
returns text language sql as $$
  select public.ingest_github_event(p_id, 'hash-' || p_id, 'push', p_github, p_repo, 'main',
    p_branch, p_items)
$$;
grant usage on schema tests to authenticated;
grant execute on all functions in schema tests to authenticated;

-- Connecting ----------------------------------------------------------------------------------
select tests.be('c2');
select throws_ok($$ select tests.connect('aa', 'acme/shop') $$, '42501', null,
  'a lead cannot connect a repository');
select tests.be('c1', 'aal1');
select throws_ok($$ select tests.connect('aa', 'acme/shop') $$, '42501', null,
  'nor a super admin without a second factor');
select tests.be('c1');
select lives_ok($$ select tests.connect('aa', 'acme/shop') $$, 'a super admin connects one');
select throws_ok($$ select tests.connect('bb', 'acme/shop') $$, '23505', null,
  'but not to a second project');
select throws_ok($$ select tests.connect('bb', 'Not a repository') $$, '23514', null, 'or with a bad name');
select lives_ok($$ select tests.connect('bb', 'acme/other') $$, 'another project has its own');
select throws_ok($$ update project_repositories set github_id = 1 $$, '42501', null,
  'nobody sets the GitHub ID by hand');
select throws_ok($$ update project_repositories set project_id = '00000000-0000-0000-0000-0000000001bb' $$,
  '42501', null, 'or moves a repository between clients');
select throws_ok('select * from github_events', '42501', null, 'nobody reads raw events');
select tests.be('c2');
select results_eq('select full_name from project_repositories', array['acme/shop'],
  'a lead sees only their own project''s');
select is_empty($$ update project_repositories set branches = '{x}' returning 1 $$, 'and cannot change it');
select is_empty('delete from project_repositories returning 1', 'or disconnect it');
select is_empty('select * from processing_jobs', 'or see jobs');
select throws_ok($$ select retry_job(gen_random_uuid()) $$, '42501', null, 'or retry them');
select throws_ok($$ select tests.event('x', 'acme/shop', 1) $$, '42501', null, 'or invent events');
select throws_ok('select * from claim_jobs(1, 60)', '42501', null, 'or take jobs');
select tests.be('a1', 'aal1');
select is_empty('select * from project_repositories', 'a client sees no repositories');

-- Receiving -----------------------------------------------------------------------------------
reset role;
select is(tests.event('1', 'stranger/repo', 9), 'unknown', 'unknown repositories are dropped');
select is(tests.event('1', 'acme/shop', 100, 'experiment'), 'ignored', 'so are unwatched branches');
select is(tests.event('1', 'acme/shop', 100, 'main', '[]'), 'ignored', 'and events with nothing in them');
select is((select count(*)::int from github_events where delivery_id in ('1', '2')), 0, 'none is stored');
select is(tests.event('1', 'Acme/Shop', 100), 'queued', 'a watched one is queued, whatever its capitals');
select is(tests.event('1', 'acme/shop', 100), 'duplicate', 'but only once');
select is(ingest_github_event('2', 'hash-1', 'push', 100, 'acme/shop', 'main', 'main',
  '[{"kind":"commit"}]'), 'duplicate', 'even under a new delivery ID');
select is((select count(*)::int from processing_jobs), 1, 'so one job is queued');
select is(tests.event('3', 'acme/shop', 666), 'unknown', 'a different repository under the same name is refused');
select is(tests.event('4', 'acme/renamed', 100), 'queued', 'the same one under a new name is accepted');
update project_repositories set branches = '{release}' where full_name = 'acme/shop';
select is(tests.event('5', 'acme/shop', 100, 'main'), 'ignored', 'chosen branches replace the default');
select is(tests.event('5', 'acme/shop', 100, 'release'), 'queued', 'and are watched');
select is(tests.event('6', 'acme/shop', 100, null), 'queued', 'events without a branch are kept');
update client_organisations set status = 'suspended' where name = 'Client A';
select is(tests.event('7', 'acme/shop', 100, 'release'), 'paused', 'nothing is taken for a suspended client');
update client_organisations set status = 'active' where name = 'Client A';
update projects set archived_at = now() where name = 'Project A';
select is(tests.event('7', 'acme/shop', 100, 'release'), 'paused', 'or an archived project');
update projects set archived_at = null where name = 'Project A';

-- Processing ----------------------------------------------------------------------------------
delete from processing_jobs where payload ->> 'event' not in
  (select id::text from github_events where delivery_id = '1');
create temp table claimed as select * from claim_jobs(10, 60);
select is((select attempts from claimed), 1, 'a worker takes the job');
select is_empty('select * from claim_jobs(10, 60)', 'and no other worker can');
select is(finish_job((select id from claimed), 2, null), false, 'or finish it');
select lives_ok($$ select save_github_activity(id, items) from github_events where delivery_id = '1' $$,
  'activity is saved');
select lives_ok($$ select save_github_activity(id, '[{"kind":"commit","title":"Again","at":"2026-12-01"}]')
  from github_events where delivery_id = '1' $$, 'doing it twice is harmless');
select results_eq($$ select title from github_activity where project_id = '00000000-0000-0000-0000-0000000001aa' $$,
  array['Hi'], 'and changes nothing');
select is((select items from github_events where delivery_id = '1'), null, 'the raw event is emptied');
select is(finish_job((select id from claimed), 1, 'E1'), true, 'a failure is recorded');
select is((select status from processing_jobs), 'queued', 'and will be retried');
select ok((select run_after > now() + interval '14 seconds' from processing_jobs), 'after a pause');
select is_empty('select * from claim_jobs(10, 60)', 'not at once');
update processing_jobs set run_after = now() - interval '1 second', attempts = 4;
select is((select attempts from claim_jobs(10, 60)), 5, 'the fifth try');
select finish_job((select id from claimed), 5, 'E5');
select is((select status from processing_jobs), 'dead', 'is the last');
select tests.be('c1');
select is(retry_job((select id from processing_jobs)), true, 'a super admin can start it again');
reset role;
select is((select count(*)::int from claim_jobs(10, 60)), 1, 'it runs');
update processing_jobs set locked_until = now() - interval '1 second';
select is((select attempts from claim_jobs(10, 60)), 2, 'a vanished worker''s job is taken over');
select is(finish_job((select id from claimed), 1, null), false, 'the vanished worker cannot finish it');
select is(finish_job((select id from claimed), 2, null), true, 'the new one can');
update processing_jobs set status = 'running', attempts = 5, locked_until = now() - interval '1 second';
select is_empty('select * from claim_jobs(10, 60)', 'a job that keeps vanishing is given up');
select is((select status from processing_jobs), 'dead', 'and marked so');

-- Reading -------------------------------------------------------------------------------------
select tests.be('c2');
select results_eq('select title from github_activity', array['Hi'], 'a lead sees their activity');
select tests.be('c4');
select is_empty('select * from github_activity', 'unassigned staff do not');
select tests.be('a1', 'aal1');
select is_empty('select * from github_activity', 'nor does the client');
select is_empty('select * from processing_jobs', 'who sees no jobs either');

-- Disconnecting -------------------------------------------------------------------------------
select tests.be('c1');
select lives_ok($$ delete from project_repositories where full_name = 'acme/shop' $$, 'a super admin disconnects');
select isnt_empty('select * from github_activity where title = ''Hi''', 'past activity stays');
select isnt_empty($$ select 1 from audit_logs where action = 'project_repositories.delete'
  and details -> 'full_name' ->> 'from' = 'acme/shop' $$, 'and it is audited');
reset role;
select is(tests.event('8', 'acme/shop', 100), 'unknown', 'nothing more is taken');

select * from finish();
rollback;
