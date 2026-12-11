begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

-- Clients A and B; staff: c2 lead of A's project, c3 member of it, c4 unassigned.
insert into auth.users (id, email) select ('00000000-0000-0000-0000-0000000000' || x)::uuid,
  x || '@t.test' from unnest(array['a1', 'b1', 'c2', 'c3', 'c4']) x;
insert into profiles (id, email, full_name)
  select id, email, split_part(email, '@', 1) from auth.users where email like '%@t.test';
insert into client_organisations (id, name, status) values
  ('00000000-0000-0000-0000-00000000000a', 'Client A', 'active'),
  ('00000000-0000-0000-0000-00000000000b', 'Client B', 'active');
insert into client_memberships (user_id, organisation_id) values
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000a'),
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-00000000000b');
insert into staff_members (user_id, role) values
  ('00000000-0000-0000-0000-0000000000c2', 'staff'),
  ('00000000-0000-0000-0000-0000000000c3', 'staff'),
  ('00000000-0000-0000-0000-0000000000c4', 'staff');
insert into projects (id, organisation_id, name, type) values
  ('00000000-0000-0000-0000-0000000001aa', '00000000-0000-0000-0000-00000000000a', 'Project A', 'Other'),
  ('00000000-0000-0000-0000-0000000001bb', '00000000-0000-0000-0000-00000000000b', 'Project B', 'Other');
insert into project_members (project_id, user_id, role) values
  ('00000000-0000-0000-0000-0000000001aa', '00000000-0000-0000-0000-0000000000c2', 'lead'),
  ('00000000-0000-0000-0000-0000000001aa', '00000000-0000-0000-0000-0000000000c3', 'member');
insert into milestones (id, project_id, organisation_id, position, name, weight) values
  ('00000000-0000-0000-0000-0000000002aa', '00000000-0000-0000-0000-0000000001aa', '00000000-0000-0000-0000-00000000000a', 1, 'A one', 100),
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
create function tests.publish(p_id text, p_project text, p_org text, p_milestone text default null)
returns void language sql as $$
  insert into public.progress_updates (id, project_id, organisation_id, milestone_id, title, summary)
  values (('00000000-0000-0000-0000-0000000003' || p_id)::uuid,
    ('00000000-0000-0000-0000-0000000001' || p_project)::uuid,
    ('00000000-0000-0000-0000-00000000000' || p_org)::uuid,
    ('00000000-0000-0000-0000-0000000002' || p_milestone)::uuid, 'Update ' || p_id, 'Words')
$$;
grant usage on schema tests to authenticated;
grant execute on all functions in schema tests to authenticated;

-- Publishing ----------------------------------------------------------------------------------
select tests.be('c2', 'aal1');
select throws_ok($$ select tests.publish('01', 'aa', 'a') $$, '42501', null,
  'a lead without a second factor cannot publish');
select tests.be('c2');
select lives_ok($$ select tests.publish('01', 'aa', 'a', 'aa') $$, 'a lead publishes');
select throws_ok($$ select tests.publish('01', 'aa', 'a') $$, '23505', null, 'but not the same update twice');
select throws_ok($$ select tests.publish('02', 'bb', 'b') $$, '42501', null, 'or to another project');
select throws_ok($$ select tests.publish('02', 'aa', 'b') $$, '23503', null, 'or to another client');
select throws_ok($$ select tests.publish('02', 'aa', 'a', 'bb') $$, '23503', null,
  'or about another project''s milestone');
select throws_ok($$ insert into progress_updates (project_id, organisation_id, title, summary, author_id)
  values ('00000000-0000-0000-0000-0000000001aa', '00000000-0000-0000-0000-00000000000a', 'X', 'X',
    '00000000-0000-0000-0000-0000000000c3') $$, '42501', null, 'or in someone else''s name');
select lives_ok($$ select tests.publish('04', 'aa', 'a') $$, 'a second update');
select tests.be('c3');
select throws_ok($$ select tests.publish('02', 'aa', 'a') $$, '42501', null, 'a team member cannot publish');
select is_empty($$ update progress_updates set title = 'X' returning 1 $$, 'or correct');
select is((select count(*)::int from progress_updates), 2, 'but can read');
select tests.be('c4');
select is_empty('select * from progress_updates', 'unassigned staff cannot');
select tests.be('a1', 'aal1');
select throws_ok($$ select tests.publish('02', 'aa', 'a') $$, '42501', null, 'a client cannot publish');
select is_empty($$ update progress_updates set title = 'X' returning 1 $$, 'or correct');
select throws_ok('delete from progress_updates', '42501', null, 'or delete');

-- Reading -------------------------------------------------------------------------------------
select results_eq('select title, author_name(u) from progress_updates u order by title',
  $$ values ('Update 01', 'c2'), ('Update 04', 'c2') $$, 'a client reads updates and who wrote them');
select tests.be('b1', 'aal1');
select is_empty('select * from progress_updates', 'another client reads none');
select is((select author_name(row('00000000-0000-0000-0000-000000000301', null, null, null, null, null,
  null, null, null, null, null, null, null, null)::progress_updates)), null, 'and cannot learn the author');
select tests.be('c2');
select lives_ok($$ update progress_updates set withdrawn_at = now() where title = 'Update 04' $$,
  'a lead takes an update back');
select tests.be('a1', 'aal1');
select results_eq('select title from progress_updates', array['Update 01'], 'so the client no longer sees it');
select tests.be('c3');
select is((select count(*)::int from progress_updates), 2, 'while staff still do');

-- Ending access -------------------------------------------------------------------------------
reset role;
select isnt_empty($$ select 1 from audit_logs where action = 'progress_updates.insert'
  and details -> 'title' ->> 'to' = 'Update 01' $$, 'publishing is audited');
delete from milestones where id = '00000000-0000-0000-0000-0000000002aa';
select is((select milestone_id from progress_updates where title = 'Update 01'), null,
  'an update outlives its milestone');
update projects set archived_at = now() where id = '00000000-0000-0000-0000-0000000001aa';
select tests.be('a1', 'aal1');
select is_empty('select * from progress_updates', 'archiving the project hides its updates');
select tests.be('c2');
select throws_ok($$ select tests.publish('05', 'aa', 'a') $$, '42501', null, 'and stops new ones');

select * from finish();
rollback;
