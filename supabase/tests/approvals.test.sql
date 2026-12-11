begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

-- Clients A and B. a1 approves for A, a2 may only read, b1 approves for B.
-- Staff: c1 super admin, c2 lead of A's project, c3 member of it, c4 unassigned.
insert into auth.users (id, email) select ('00000000-0000-0000-0000-0000000000' || x)::uuid,
  x || '@t.test' from unnest(array['a1', 'a2', 'b1', 'c1', 'c2', 'c3', 'c4']) x;
insert into profiles (id, email, full_name)
  select id, email, 'Person ' || split_part(email, '@', 1) from auth.users where email like '%@t.test';
insert into client_organisations (id, name, status) values
  ('00000000-0000-0000-0000-00000000000a', 'Client A', 'active'),
  ('00000000-0000-0000-0000-00000000000b', 'Client B', 'active');
insert into client_memberships (user_id, organisation_id, can_approve) values
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000a', false),
  ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000000a', false),
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-00000000000b', true);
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
create function tests.create(p_id text, p_project text, p_milestone uuid default null)
returns void language sql as $$
  select public.create_deliverable(('00000000-0000-0000-0000-0000000003' || p_id)::uuid,
    ('00000000-0000-0000-0000-0000000001' || p_project)::uuid, 'Homepage', p_milestone,
    'A design', null, null, null)
$$;
-- Works for anyone, so that refusals come from the rules and not from failing to find an ID.
create function tests.v(p_number integer) returns uuid
language sql security definer as $$
  select id from public.deliverable_versions
  where deliverable_id = '00000000-0000-0000-0000-0000000003aa' and number = p_number
$$;
create function tests.status(p_number integer) returns text
language sql security definer as $$
  select status from public.deliverable_versions where id = tests.v(p_number)
$$;
create function tests.next() returns void language sql as $$
  select public.start_version('00000000-0000-0000-0000-0000000003aa', 'Newer', null, null, null)
$$;
create function tests.attach(p_number integer, p_type text default 'image/png') returns void
language sql as $$
  insert into public.attachments (version_id, project_id, organisation_id, name, type, size)
  values (tests.v(p_number), '00000000-0000-0000-0000-0000000001aa',
    '00000000-0000-0000-0000-00000000000a', 'a.png', p_type, 10)
$$;
create function tests.path() returns text language sql security definer as $$
  select path from public.attachments where version_id = tests.v(1) limit 1
$$;
grant usage on schema tests to authenticated;
grant execute on all functions in schema tests to authenticated;

-- Preparing -----------------------------------------------------------------------------------
select tests.be('c4');
select throws_ok($$ select tests.create('aa', 'aa') $$, '42501', null, 'unassigned staff cannot prepare');
select tests.be('a1', 'aal1');
select throws_ok($$ select tests.create('aa', 'aa') $$, '42501', null, 'nor can a client');
select tests.be('c3', 'aal1');
select throws_ok($$ select tests.create('aa', 'aa') $$, '42501', null, 'nor a member without a second factor');
select tests.be('c3');
select throws_ok($$ select tests.create('aa', 'bb') $$, '42501', null, 'nor on another project');
select throws_ok($$ select tests.create('aa', 'aa', '00000000-0000-0000-0000-0000000002bb') $$,
  '23503', null, 'or about another project''s milestone');
select lives_ok($$ select tests.create('aa', 'aa') $$, 'a member prepares one');
select throws_ok($$ select tests.create('aa', 'aa') $$, '23505', null, 'sending the form twice adds nothing');
select throws_ok($$ select public.save_version(tests.v(1), 'T', null, 'D', null, 'http://x.test', null) $$,
  '23514', null, 'previews must be encrypted');
select throws_ok($$ select public.save_version(tests.v(1), 'T', null, 'D', null, 'javascript:alert(1)', null) $$,
  '23514', null, 'and must be web pages');
select lives_ok($$ select public.save_version(tests.v(1), 'New title', null, 'D', null, 'https://x.test', null) $$,
  'it can be edited');
select is((select title from deliverables), 'New title', 'title included');
select throws_ok($$ update deliverable_versions set status = 'approved' $$, '42501', null,
  'but not marked approved');
select throws_ok($$ insert into approval_decisions (version_id, project_id, organisation_id, reviewer_id,
    reviewer_name, decision) values (tests.v(1), '00000000-0000-0000-0000-0000000001aa',
    '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1', 'x', 'approved') $$,
  '42501', null, 'nor answered by staff');

-- Files ---------------------------------------------------------------------------------------
select throws_ok($$ select tests.attach(1, 'text/html') $$, '23514', null, 'web pages cannot be attached');
select lives_ok($$ select tests.attach(1) $$, 'pictures can');
select lives_ok($$ select tests.attach(1) from generate_series(1, 4) $$, 'up to five');
select throws_ok($$ select tests.attach(1) $$, '42501', null, 'and no more');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('deliverables', 'made/up') $$,
  '42501', null, 'a file must belong to something');
select lives_ok($$ insert into storage.objects (bucket_id, name) values ('deliverables', tests.path()) $$,
  'this one does');
select is((select count(*)::int from storage.objects where name = tests.path()), 1, 'and can be read');
select tests.be('c4');
select is_empty('select 1 from storage.objects', 'but not by unassigned staff');
select tests.be('a1', 'aal1');
select is_empty('select 1 from storage.objects', 'nor by the client before it is sent');
select is_empty('select 1 from deliverables', 'who does not see the deliverable');
select is_empty('select 1 from deliverable_versions', 'or its version');
select is_empty('select 1 from attachments', 'or its files');
select throws_ok($$ select decide_version(tests.v(1), 'approved', null) $$, '42501', null, 'or approve it');

-- Sending -------------------------------------------------------------------------------------
select tests.be('c3');
select throws_ok($$ select submit_version(tests.v(1)) $$, '42501', null, 'a member cannot send it');
select tests.be('c2');
select throws_like($$ select submit_version(tests.v(1)) $$, 'Nobody at this client%',
  'a lead cannot while nobody could answer');
reset role;
update client_memberships set can_approve = true where user_id = '00000000-0000-0000-0000-0000000000a1';
select tests.be('a1', 'aal1');
select throws_ok($$ select decide_version(tests.v(1), 'approved', null) $$, 'P0001', null,
  'an approver cannot answer before it is sent');
select tests.be('c2');
select lives_ok($$ select submit_version(tests.v(1)) $$, 'a lead sends it');
select throws_ok($$ select submit_version(tests.v(1)) $$, 'P0001', null, 'once');
select throws_ok($$ select save_version(tests.v(1), 'T', null, 'D', null, null, null) $$, 'P0001', null,
  'after which it cannot be edited');
select throws_ok($$ select discard_version(tests.v(1)) $$, 'P0001', null, 'or discarded');
select throws_ok($$ select tests.attach(1) $$, '42501', null, 'or given files');
select is_empty($$ delete from attachments returning 1 $$, 'or lose them');
select throws_ok($$ select decide_version(tests.v(1), 'approved', null) $$, '42501', null,
  'and staff cannot answer for the client');
select tests.be('c1');
select throws_ok($$ select decide_version(tests.v(1), 'approved', null) $$, '42501', null,
  'not even a super admin');

-- Answering -----------------------------------------------------------------------------------
select tests.be('b1', 'aal1');
select is_empty('select 1 from deliverables', 'another client sees nothing');
select is_empty('select 1 from deliverable_versions', 'no version');
select is_empty('select 1 from attachments', 'no files');
select is_empty('select 1 from storage.objects', 'in storage either');
select throws_ok($$ select decide_version(tests.v(1), 'approved', null) $$, '42501', null, 'and cannot answer');
select tests.be('a2', 'aal1');
select is((select count(*)::int from deliverables), 1, 'a colleague who may not approve sees it');
select throws_ok($$ select decide_version(tests.v(1), 'approved', null) $$, '42501', null, 'but cannot answer');
select throws_ok('select created_by from deliverable_versions', '42501', null, 'or learn staff IDs');
select tests.be('a1', 'aal1');
select is((select count(*)::int from storage.objects where name = tests.path()), 1, 'the approver can open the file');
select throws_ok($$ delete from deliverables $$, '42501', null, 'but delete nothing');
select throws_ok($$ select submit_version(tests.v(1)) $$, '42501', null, 'or send anything');
select throws_ok($$ select decide_version(tests.v(1), 'changes_requested', '  ') $$, '23514', null,
  'asking for changes needs a reason');
select throws_ok($$ select decide_version(tests.v(1), 'superseded', 'x') $$, '23514', null,
  'only the two answers exist');
select is(tests.status(1), 'submitted', 'so it still waits');
select lives_ok($$ select decide_version(tests.v(1), 'changes_requested', 'Larger logo') $$, 'with one it is recorded');
select throws_ok($$ select decide_version(tests.v(1), 'approved', null) $$, 'P0001', null, 'and stands');
select results_eq('select reviewer_name, decision, feedback from approval_decisions',
  $$ values ('Person a1', 'changes_requested', 'Larger logo') $$, 'with who said what');
select throws_ok('select reviewer_id from approval_decisions', '42501', null, 'but not their ID');
reset role;
select throws_ok('update approval_decisions set feedback = null', '42501', null, 'nothing can change it');
select throws_ok('delete from approval_decisions', '42501', null, 'or delete it');

-- A new version -------------------------------------------------------------------------------
select tests.be('a1', 'aal1');
select throws_ok('select tests.next()', '42501', null, 'a client cannot start one');
select tests.be('c3');
select lives_ok('select tests.next()', 'a member starts one');
select throws_ok('select tests.next()', 'P0001', null, 'one at a time');
select lives_ok($$ select save_version(tests.v(2), 'Sneaky', null, 'D', null, null, null) $$, 'which can be edited');
select is((select title from deliverables), 'New title', 'but keeps the title');
select lives_ok($$ select discard_version(tests.v(2)) $$, 'and discarded');
select is((select count(*)::int from deliverable_versions), 1, 'leaving the first');
select tests.next();
select tests.be('a1', 'aal1');
select is((select max(number) from deliverable_versions), 1, 'the client does not see it yet');
select tests.be('c2');
select submit_version(tests.v(2));
select tests.next();
select submit_version(tests.v(3));
select is(tests.status(2), 'superseded', 'a newer version replaces one that is waiting');
select is(tests.status(1), 'changes_requested', 'but never an answer');
select tests.be('a1', 'aal1');
select throws_ok($$ select decide_version(tests.v(2), 'approved', null) $$, 'P0001', null,
  'the replaced one cannot be answered');
reset role;
update client_memberships set can_approve = false where user_id = '00000000-0000-0000-0000-0000000000a1';
select tests.be('a1', 'aal1');
select throws_ok($$ select decide_version(tests.v(3), 'approved', null) $$, '42501', null,
  'losing the right to approve applies at once');
reset role;
update client_memberships set can_approve = true where user_id = '00000000-0000-0000-0000-0000000000a1';
update client_organisations set status = 'suspended' where name = 'Client A';
select tests.be('a1', 'aal1');
select throws_ok($$ select decide_version(tests.v(3), 'approved', null) $$, '42501', null,
  'as does suspension');
select is_empty('select 1 from storage.objects', 'which closes the files too');
reset role;
update client_organisations set status = 'active' where name = 'Client A';
select tests.be('a1', 'aal1');
select lives_ok($$ select decide_version(tests.v(3), 'approved', 'Lovely') $$, 'the approver approves');
select is((select count(*)::int from approval_decisions), 2, 'and both answers remain');

-- Archived projects ---------------------------------------------------------------------------
select tests.be('c3');
select tests.next();
reset role;
update projects set archived_at = now() where name = 'Project A';
select tests.be('c2');
select throws_ok($$ select submit_version(tests.v(4)) $$, '42501', null, 'archived work cannot be sent');
select throws_ok($$ select discard_version(tests.v(4)) $$, '42501', null, 'or changed');
select tests.be('a1', 'aal1');
select is_empty('select 1 from deliverables', 'and the client no longer sees it');

-- Edits to AI drafts --------------------------------------------------------------------------
reset role;
update projects set archived_at = null where name = 'Project A';
insert into ai_generation_runs (id, project_id, status) values
  ('00000000-0000-0000-0000-0000000004aa', '00000000-0000-0000-0000-0000000001aa', 'queued');
select save_draft('00000000-0000-0000-0000-0000000004aa', 'm', '{"title":"AI"}', '{}');
create function tests.draft() returns uuid language sql security definer as $$
  select id from public.ai_update_drafts where project_id = '00000000-0000-0000-0000-0000000001aa'
$$;
create function tests.edit(p_title text) returns void language sql as $$
  select public.save_draft_edits(tests.draft(), p_title, 'S', null, null, null, null)
$$;
grant execute on all functions in schema tests to authenticated;
select tests.be('c3');
select throws_ok($$ select tests.edit('No') $$, '42501', null, 'a member cannot edit a draft');
select tests.be('a1', 'aal1');
select throws_ok($$ select tests.edit('No') $$, '42501', null, 'nor can a client');
select tests.be('c2');
select lives_ok($$ select tests.edit('One') $$, 'a lead can');
select lives_ok($$ select publish_draft(tests.draft(), 'Two', 'S', null, null, null, null) $$, 'and publish it');
select results_eq('select title, editor_name from ai_draft_revisions order by id',
  $$ values ('One', 'Person c2'), ('Two', 'Person c2') $$, 'keeping every edit');
select is((select output ->> 'title' from ai_update_drafts), 'AI', 'and what the AI wrote');
select throws_ok($$ select tests.edit('Three') $$, 'P0001', null, 'it cannot be edited afterwards');
select throws_ok($$ update ai_draft_revisions set title = 'x' $$, '42501', null, 'nor its history');
select tests.be('a1', 'aal1');
select is_empty('select 1 from ai_draft_revisions', 'the client sees none of it');
select is((select count(*)::int from progress_updates where title = 'Two'), 1, 'only the update');

select * from finish();
rollback;
