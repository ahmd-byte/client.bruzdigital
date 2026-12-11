begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

-- Clients A and B; staff: c1 super admin, c2 lead of A's project, c3 member of it, c4 unassigned.
insert into auth.users (id, email) select ('00000000-0000-0000-0000-0000000000' || x)::uuid,
  x || '@t.test' from unnest(array['a1', 'b1', 'c1', 'c2', 'c3', 'c4']) x;
insert into profiles (id, email, full_name)
  select id, email, split_part(email, '@', 1) from auth.users where email like '%@t.test';
insert into client_organisations (id, name, status) values
  ('00000000-0000-0000-0000-00000000000a', 'Client A', 'active'),
  ('00000000-0000-0000-0000-00000000000b', 'Client B', 'active');
insert into client_memberships (user_id, organisation_id, can_approve) values
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000a', true),
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-00000000000b', true);
insert into staff_members (user_id, role, job_title) values
  ('00000000-0000-0000-0000-0000000000c1', 'super_admin', 'Founder'),
  ('00000000-0000-0000-0000-0000000000c2', 'staff', 'Lead developer'),
  ('00000000-0000-0000-0000-0000000000c3', 'staff', 'Designer'),
  ('00000000-0000-0000-0000-0000000000c4', 'staff', null);
insert into projects (id, organisation_id, name, type) values
  ('00000000-0000-0000-0000-0000000001aa', '00000000-0000-0000-0000-00000000000a', 'Project A', 'Other'),
  ('00000000-0000-0000-0000-0000000001bb', '00000000-0000-0000-0000-00000000000b', 'Project B', 'Other');
insert into project_members (project_id, user_id, role) values
  ('00000000-0000-0000-0000-0000000001aa', '00000000-0000-0000-0000-0000000000c2', 'lead'),
  ('00000000-0000-0000-0000-0000000001aa', '00000000-0000-0000-0000-0000000000c3', 'member');

create schema tests;
create function tests.be(p_user text, p_aal text default 'aal2') returns void
language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object(
    'sub', '00000000-0000-0000-0000-0000000000' || p_user,
    'role', 'authenticated', 'aal', p_aal)::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function tests.a() returns uuid language sql immutable as
  $$ select '00000000-0000-0000-0000-0000000001aa'::uuid $$;
create function tests.b() returns uuid language sql immutable as
  $$ select '00000000-0000-0000-0000-0000000001bb'::uuid $$;
create function tests.u(p text) returns uuid language sql immutable as
  $$ select ('00000000-0000-0000-0000-0000000000' || p)::uuid $$;
-- Each milestone is {name, weight} plus defaults; keeps the IDs of rows with the same name.
create function tests.save(p_project uuid, p_rows jsonb, p_version text default null)
returns void language sql as $$
  select public.save_milestones(p_project, coalesce(p_version, public.plan_version(p_project)),
    (select coalesce(jsonb_agg(jsonb_build_object('clientVisible', true) || r
      || coalesce((select jsonb_build_object('id', m.id) from public.milestones m
        where m.project_id = p_project and m.name = r ->> 'name'), '{}')), '[]')
      from jsonb_array_elements(p_rows) r))
$$;
grant usage on schema tests to authenticated;
grant execute on all functions in schema tests to authenticated;

-- Creating ------------------------------------------------------------------------------------
select tests.be('c2');
select throws_ok($$ select create_project('00000000-0000-0000-0000-00000000000a', 'X', 'Other', tests.u('c2')) $$,
  '42501', null, 'a lead cannot create projects');
select tests.be('a1');
select throws_ok($$ select create_project('00000000-0000-0000-0000-00000000000a', 'X', 'Other', tests.u('c2')) $$,
  '42501', null, 'nor can a client');
select tests.be('c1', 'aal1');
select throws_ok($$ select create_project('00000000-0000-0000-0000-00000000000a', 'X', 'Other', tests.u('c2')) $$,
  '42501', null, 'nor an admin without a second factor');
select tests.be('c1');
select lives_ok($$ select create_project('00000000-0000-0000-0000-00000000000a', 'From template', 'Other',
  tests.u('c2'), (select id from project_templates where name = 'Website')) $$, 'a super admin can');
select results_eq(
  $$ select name, weight from milestones where project_id =
     (select id from projects where name = 'From template') order by position $$,
  $$ select name, weight from project_template_milestones where template_id =
     (select id from project_templates where name = 'Website') order by position $$,
  'the template is copied in');
select lives_ok($$ select save_template((select id from project_templates where name = 'Website'),
  'Website', '[{"name":"Only","weight":100}]') $$, 'a super admin can edit a template');
select is((select count(*)::int from milestones where project_id =
  (select id from projects where name = 'From template')), 6, 'without changing existing projects');
select throws_ok($$ select save_template(null, 'Bad', '[{"name":"Only","weight":90}]') $$,
  'P0001', null, 'a template must total 100');
select throws_ok($$ select save_template(null, 'AI automation', '[{"name":"Only","weight":100}]') $$,
  'P0001', null, 'and have its own name');
select tests.be('c2');
select throws_ok($$ select save_template(null, 'Mine', '[{"name":"Only","weight":100}]') $$,
  '42501', null, 'a lead cannot edit templates');

-- Who sees what -------------------------------------------------------------------------------
select tests.be('a1', 'aal1');
select results_eq($$ select name from projects where id in (tests.a(), tests.b()) $$,
  array['Project A'], 'a client sees only its own project');
select tests.be('c2');
select results_eq('select id from projects where id in (tests.a(), tests.b())',
  array[tests.a()], 'a lead sees only assigned projects');
select results_eq($$ select name from client_organisations where name like 'Client _' $$,
  array['Client A'], 'and only that client');
select tests.be('c4');
select is_empty('select id from projects', 'unassigned staff see no projects');
select is_empty('select id from milestones', 'no milestones');
select is_empty('select * from project_members', 'no members');
select is_empty('select * from project_team(tests.a())', 'no team');
select is_empty('select * from assignable_staff(tests.a())', 'and no staff list');
select is((select progress(row(tests.a(), null, null, null, null, null, null, null, null, null, null, null)::projects)),
  null, 'nor progress by asking directly');
select tests.be('c2', 'aal1');
select is_empty('select id from projects', 'a lead without a second factor sees nothing');
select tests.be('c1');
select is((select count(*)::int from projects where id in (tests.a(), tests.b())), 2,
  'a super admin sees every project');

-- Planning ------------------------------------------------------------------------------------
select tests.be('c3');
select throws_ok($$ select tests.save(tests.a(), '[{"name":"M","weight":100}]') $$, '42501', null,
  'a team member cannot change the plan');
select tests.be('a1', 'aal1');
select throws_ok($$ select tests.save(tests.a(), '[{"name":"M","weight":100}]') $$, '42501', null,
  'nor a client');
select tests.be('c2');
select throws_ok($$ select tests.save(tests.b(), '[{"name":"M","weight":100}]') $$, '42501', null,
  'nor the lead of another project');
select is((select progress(p) from projects p where id = tests.a()), null,
  'a project with no milestones has no percentage');
select throws_ok($$ update projects set status = 'in_progress' where id = tests.a() $$, 'P0001', null,
  'work cannot start without milestones');
select lives_ok($$ select tests.save(tests.a(), '[{"name":"M","weight":60}]') $$,
  'weights may be incomplete while planning');
select throws_ok($$ select tests.save(tests.a(), '[{"name":"M","weight":101}]') $$, 'P0001', null,
  'but never above 100');
select throws_ok($$ update projects set status = 'in_progress' where id = tests.a() $$, 'P0001', null,
  'work cannot start until they total 100');
select lives_ok($$ select tests.save(tests.a(), '[{"name":"Requirements","weight":10},
  {"name":"Design","weight":20},{"name":"Development","weight":40},{"name":"Testing","weight":20},
  {"name":"Delivery","weight":10,"clientVisible":false}]') $$, 'a lead can save the plan');
select lives_ok($$ update projects set status = 'in_progress' where id = tests.a() $$,
  'then work can start');
select throws_ok($$ select tests.save(tests.a(), '[{"name":"M","weight":90}]') $$, 'P0001', null,
  'after which weights must stay at 100');
select throws_ok($$ select tests.save(tests.a(), '[{"name":"M","weight":100}]', 'stale') $$, 'P0001', null,
  'an out-of-date page cannot overwrite the plan');
reset role;
insert into milestones (id, project_id, organisation_id, position, name, weight) values
  ('00000000-0000-0000-0000-0000000002bb', tests.b(), '00000000-0000-0000-0000-00000000000b', 1, 'B only', 100);
select throws_ok($$ insert into milestones (project_id, organisation_id, position, name, weight)
  values (tests.a(), '00000000-0000-0000-0000-00000000000b', 9, 'X', 0) $$, '23503', null,
  'a milestone cannot point at another client');
select tests.be('c2');
select throws_ok($$ select save_milestones(tests.a(), plan_version(tests.a()),
  '[{"id":"00000000-0000-0000-0000-0000000002bb","name":"Stolen","weight":100,"clientVisible":true}]') $$,
  '42501', null, 'a plan cannot take a milestone from another project');

-- Progress ------------------------------------------------------------------------------------
select lives_ok($$ update milestones set status = 'completed', completion = 100
  where project_id = tests.a() and name in ('Requirements', 'Design') $$, 'a lead records progress');
update milestones set status = 'in_progress', completion = 50
  where project_id = tests.a() and name = 'Development';
select is((select progress(p) from projects p where id = tests.a()), 50, 'the worked example gives 50%');
select throws_ok($$ update milestones set completion = 101 where name = 'Testing' and project_id = tests.a() $$,
  '23514', null, 'a percentage cannot pass 100');
select throws_ok($$ update milestones set completion = -1 where name = 'Testing' and project_id = tests.a() $$,
  '23514', null, 'or be negative');
select throws_ok($$ update milestones set completion = 100 where name = 'Development' and project_id = tests.a() $$,
  '23514', null, 'or disagree with the status');
select throws_ok($$ update milestones set weight = 99 where project_id = tests.a() $$, '42501', null,
  'weights change only through the plan');
select tests.be('c3');
select is_empty($$ update milestones set status = 'in_progress' where project_id = tests.a() returning 1 $$,
  'a team member cannot record progress');
select tests.be('a1', 'aal1');
select is_empty($$ update milestones set status = 'in_progress' where project_id = tests.a() returning 1 $$,
  'nor can a client');
select is((select count(*)::int from milestones where project_id = tests.a()), 4,
  'a client does not see hidden milestones');
select is((select progress(p) from projects p where id = tests.a()), 50,
  'but sees the same overall progress');
select is_empty('select id from milestones where project_id = tests.b()', 'and nothing of other clients');

-- Status --------------------------------------------------------------------------------------
select is_empty($$ update projects set status = 'on_hold' returning 1 $$, 'a client cannot change status');
select tests.be('c3');
select is_empty($$ update projects set status = 'on_hold' returning 1 $$, 'nor can a team member');
select tests.be('c2');
select throws_ok($$ update projects set status = 'maintenance' where id = tests.a() $$, 'P0001', null,
  'steps cannot be skipped');
select lives_ok($$ update projects set status = 'completed' where id = tests.a() $$, 'a lead can complete');
select throws_ok($$ update projects set status = 'in_progress' where id = tests.a() $$, 'P0001', null,
  'but not reopen');
select tests.be('c1');
select lives_ok($$ update projects set status = 'in_progress' where id = tests.a() $$, 'a super admin can reopen');

-- Team ----------------------------------------------------------------------------------------
select tests.be('a1', 'aal1');
select results_eq('select user_id, full_name, job_title, role from project_team(tests.a())',
  $$ values (null::uuid, 'c2', 'Lead developer', 'lead'), (null, 'c3', 'Designer', 'member') $$,
  'a client sees names and titles only');
select is_empty('select * from project_team(tests.b())', 'and no other client''s team');
select is_empty('select * from project_members', 'or the member list itself');
select throws_ok($$ select set_project_member(tests.a(), tests.u('c4'), 'member') $$, '42501', null,
  'a client cannot change the team');
select tests.be('c3');
select throws_ok($$ select set_project_member(tests.a(), tests.u('c3'), 'lead') $$, '42501', null,
  'a member cannot promote themselves');
select tests.be('c2');
select lives_ok($$ select set_project_member(tests.a(), tests.u('c4'), 'member') $$, 'a lead adds members');
select throws_ok($$ select set_project_member(tests.a(), tests.u('c4'), 'lead') $$, '42501', null,
  'but cannot choose the lead');
select throws_ok($$ select set_project_member(tests.b(), tests.u('c2'), 'member') $$, '42501', null,
  'or join another project');
select tests.be('c1');
select throws_ok($$ select set_project_member(tests.a(), tests.u('c2'), null) $$, 'P0001', null,
  'a project cannot lose its lead');
select lives_ok($$ select set_project_member(tests.a(), tests.u('c4'), 'lead') $$, 'a super admin changes the lead');
select results_eq($$ select user_id from project_members where project_id = tests.a() and role = 'lead' $$,
  array[tests.u('c4')], 'and there is still exactly one');
select set_project_member(tests.a(), tests.u('c2'), 'lead');

-- Tasks ---------------------------------------------------------------------------------------
select tests.be('c2');
create function pg_temp.milestone(p_name text) returns uuid language sql as
  $$ select id from public.milestones where project_id = tests.a() and name = p_name $$;
select lives_ok($$ insert into tasks (project_id, milestone_id, title, assignee_id) values
  (tests.a(), pg_temp.milestone('Testing'), 'Lead task', tests.u('c2')),
  (tests.a(), pg_temp.milestone('Testing'), 'Member task', tests.u('c3')) $$, 'a lead adds tasks');
select throws_ok($$ insert into tasks (project_id, milestone_id, title)
  values (tests.a(), '00000000-0000-0000-0000-0000000002bb', 'X') $$, '23503', null,
  'a task cannot use another project''s milestone');
select throws_ok($$ insert into tasks (project_id, milestone_id, title, assignee_id)
  values (tests.a(), pg_temp.milestone('Testing'), 'X', tests.u('c1')) $$, '23503', null,
  'or be given to someone off the project');
select throws_ok($$ select tests.save(tests.a(), '[{"name":"New","weight":100}]') $$, 'P0001', null,
  'a milestone with tasks cannot be removed');
select tests.be('a1', 'aal1');
select is_empty('select * from tasks', 'a client never sees tasks');
select is_empty('select * from milestone_members', 'or who is on a milestone');
select throws_ok($$ insert into tasks (project_id, milestone_id, title)
  values (tests.a(), pg_temp.milestone('Testing'), 'X') $$, '42501', null, 'or adds any');
select tests.be('b1', 'aal1');
select is_empty('select * from tasks', 'nor does another client');
select tests.be('c3');
select is((select count(*)::int from tasks), 2, 'a member sees the project''s tasks');
select isnt_empty($$ update tasks set status = 'completed' where title = 'Member task' returning 1 $$,
  'and updates their own');
select isnt((select completed_at from tasks where title = 'Member task'), null, 'which records when');
select is_empty($$ update tasks set status = 'blocked' where title = 'Lead task' returning 1 $$,
  'but not other people''s');
select throws_ok($$ update tasks set assignee_id = tests.u('c2') where title = 'Member task' $$, '42501', null,
  'and cannot hand theirs over');
select is_empty($$ delete from tasks returning 1 $$, 'or delete any');
select lives_ok($$ insert into tasks (project_id, milestone_id, title, assignee_id)
  values (tests.a(), pg_temp.milestone('Testing'), 'Own', tests.u('c3')) $$, 'a member adds a task for themselves');
select throws_ok($$ insert into tasks (project_id, milestone_id, title, assignee_id)
  values (tests.a(), pg_temp.milestone('Testing'), 'X', tests.u('c2')) $$, '42501', null,
  'but not for others');
select tests.be('c2');
select set_project_member(tests.a(), tests.u('c3'), null);
select is((select count(*)::int from tasks where assignee_id is null), 2, 'leaving returns their tasks');
select tests.be('c3');
select is_empty('select * from tasks', 'and ends their access');

-- Archiving -----------------------------------------------------------------------------------
select tests.be('c2');
select throws_ok('select set_project_archived(tests.a(), true)', '42501', null, 'a lead cannot archive');
select tests.be('c1');
select lives_ok('select set_project_archived(tests.a(), true)', 'a super admin can');
select is_empty($$ update projects set name = 'X' where id = tests.a() returning 1 $$,
  'an archived project is read-only, even to them');
select tests.be('a1', 'aal1');
select is_empty('select * from projects where id = tests.a()', 'and hidden from the client');
select is_empty('select * from milestones where project_id = tests.a()', 'with its milestones');
select is((select progress(row(tests.a(), null, null, null, null, null, null, null, null, null, null, null)::projects)),
  null, 'and progress');
select tests.be('c1');
select set_project_archived(tests.a(), false);
select lives_ok($$ update client_organisations set status = 'archived' where name = 'Client A' $$, 'archiving the client');
select is_empty($$ update projects set name = 'X' where id = tests.a() returning 1 $$,
  'makes its projects read-only too');

-- Types and audit -----------------------------------------------------------------------------
select lives_ok($$ insert into project_types values ('Mobile app') $$, 'a super admin adds a project type');
select throws_ok($$ delete from project_types where name = 'Other' $$, '23503', null,
  'a type in use cannot be removed');
select isnt_empty($$ select 1 from audit_logs where action = 'milestones.update'
  and details -> 'completion' ->> 'to' = '50' $$, 'progress changes are audited');
select isnt_empty($$ select 1 from audit_logs where action = 'project_members.update'
  and details -> 'project' ->> 'to' = tests.a()::text $$, 'with the project');
select tests.be('c2');
select throws_ok($$ insert into project_types values ('Mine') $$, '42501', null, 'a lead cannot add types');

select * from finish();
rollback;
