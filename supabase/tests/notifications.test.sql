begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

-- Whatever is overdue on this computer would be reported too. This is rolled back.
update projects set archived_at = now();

-- Clients A and B. a1 approves for A, a2 may only read, a3 is suspended, b1 is B's.
-- Staff: c1 super admin, c2 lead of A's project, c3 member of it, c4 unassigned, c5 suspended.
insert into auth.users (id, email) select ('00000000-0000-0000-0000-0000000000' || x)::uuid,
  x || '@t.test' from unnest(array['a1', 'a2', 'a3', 'b1', 'c1', 'c2', 'c3', 'c4', 'c5']) x;
insert into profiles (id, email, full_name)
  select id, email, 'Person ' || split_part(email, '@', 1) from auth.users where email like '%@t.test';
insert into client_organisations (id, name, status) values
  ('00000000-0000-0000-0000-00000000000a', 'Client A', 'active'),
  ('00000000-0000-0000-0000-00000000000b', 'Client B', 'active');
insert into client_memberships (user_id, organisation_id, can_approve, status) values
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000a', true, 'active'),
  ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000000a', false, 'active'),
  ('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-00000000000a', true, 'suspended'),
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-00000000000b', true, 'active');
insert into staff_members (user_id, role, status) values
  ('00000000-0000-0000-0000-0000000000c1', 'super_admin', 'active'),
  ('00000000-0000-0000-0000-0000000000c2', 'staff', 'active'),
  ('00000000-0000-0000-0000-0000000000c3', 'staff', 'active'),
  ('00000000-0000-0000-0000-0000000000c4', 'staff', 'active'),
  ('00000000-0000-0000-0000-0000000000c5', 'staff', 'suspended');
insert into projects (id, organisation_id, name, type, status) values
  ('00000000-0000-0000-0000-0000000001aa', '00000000-0000-0000-0000-00000000000a', 'Project A', 'Other', 'in_progress'),
  ('00000000-0000-0000-0000-0000000001bb', '00000000-0000-0000-0000-00000000000b', 'Project B', 'Other', 'in_progress');
insert into milestones (id, project_id, organisation_id, position, name, weight, target_date,
    client_visible) values
  ('00000000-0000-0000-0000-0000000002aa', '00000000-0000-0000-0000-0000000001aa', '00000000-0000-0000-0000-00000000000a', 1, 'Design', 60, '2030-01-10', true),
  ('00000000-0000-0000-0000-0000000002ab', '00000000-0000-0000-0000-0000000001aa', '00000000-0000-0000-0000-00000000000a', 2, 'Secret', 40, null, false);

create schema tests;
create function tests.be(p_user text) returns void
language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object(
    'sub', '00000000-0000-0000-0000-0000000000' || p_user,
    'role', 'authenticated', 'aal', 'aal2')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
-- Who has been told, among the people in this file, in order.
create function tests.told(p_kind text, p_unread boolean default false) returns text
language sql security definer as $$
  select string_agg(split_part(f.email, '@', 1), ' ' order by f.email)
  from public.notifications n join public.profiles f on f.id = n.user_id
  where n.kind = p_kind and f.email like '__@t.test' and (n.read_at is null or not p_unread)
$$;
create function tests.emailed(p_kind text) returns text language sql security definer as $$
  select string_agg(split_part(f.email, '@', 1), ' ' order by f.email)
  from public.email_deliveries d join public.notifications n on n.id = d.notification_id
  join public.profiles f on f.id = n.user_id
  join public.processing_jobs j on j.idempotency_key = 'email.send:' || d.id
  where n.kind = p_kind and f.email like '__@t.test'
$$;
create function tests.clear() returns void language sql security definer as $$
  delete from public.notifications;
$$;
-- The delivery for one person, whoever is asking.
create function tests.delivery(p_kind text, p_user text) returns uuid
language sql security definer as $$
  select d.id from public.email_deliveries d
  join public.notifications n on n.id = d.notification_id
  where n.kind = p_kind and n.user_id = ('00000000-0000-0000-0000-0000000000' || p_user)::uuid
$$;
create function tests.signed_out() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '', true);
end $$;
grant usage on schema tests to authenticated;
grant execute on all functions in schema tests to authenticated;
select tests.clear();

-- Joining a project ---------------------------------------------------------------------------
select tests.be('c1');
select set_project_member('00000000-0000-0000-0000-0000000001aa', '00000000-0000-0000-0000-0000000000c1', 'member');
select is(tests.told('project_assigned'), null, 'nobody is told of what they did themselves');
select set_project_member('00000000-0000-0000-0000-0000000001aa', '00000000-0000-0000-0000-0000000000c1', null);
select set_project_member('00000000-0000-0000-0000-0000000001aa', '00000000-0000-0000-0000-0000000000c2', 'lead');
select set_project_member('00000000-0000-0000-0000-0000000001aa', '00000000-0000-0000-0000-0000000000c3', 'member');
select is(tests.told('project_assigned'), 'c2 c3', 'people are told they joined a project');
select is(tests.emailed('project_assigned'), 'c2 c3', 'and emailed');

-- Updates -------------------------------------------------------------------------------------
select tests.be('c2');
insert into progress_updates (id, project_id, organisation_id, title, summary) values
  ('00000000-0000-0000-0000-0000000003aa', '00000000-0000-0000-0000-0000000001aa', '00000000-0000-0000-0000-00000000000a', 'First news', 'Words');
select is(tests.told('update_published'), 'a1 a2', 'everyone active at the client hears of an update');
select is(tests.emailed('update_published'), null, 'clients are never emailed');
update progress_updates set title = 'Better news' where id = '00000000-0000-0000-0000-0000000003aa';
select tests.be('a1');
select results_eq('select title from notifications', array['Better news'], 'a correction changes the notice');
select tests.be('c2');
update progress_updates set withdrawn_at = now() where id = '00000000-0000-0000-0000-0000000003aa';
select is(tests.told('update_published'), null, 'taking an update back takes the notice back');
update progress_updates set withdrawn_at = null where id = '00000000-0000-0000-0000-0000000003aa';
select is(tests.told('update_published'), 'a1 a2', 'restoring it gives notice again');

-- Reading your own ----------------------------------------------------------------------------
select tests.be('a1');
select results_eq('select count(*)::int from notifications', array[1], 'people read only their own');
select throws_ok('select dedupe_key from notifications', '42501', null, 'the key is private');
select throws_ok($$ insert into notifications (user_id, kind, project_id, title, dedupe_key)
  values ('00000000-0000-0000-0000-0000000000a1', 'update_published', '00000000-0000-0000-0000-0000000001aa', 'x', 'x') $$,
  '42501', null, 'nobody can make one up');
select throws_ok($$ update notifications set title = 'x' $$, '42501', null, 'or reword one');
select throws_ok('delete from notifications', '42501', null, 'or remove one');
select is_empty('select * from email_deliveries', 'clients see no emails');
select throws_ok($$ insert into notification_preferences (user_id)
  values ('00000000-0000-0000-0000-0000000000a1') $$, '42501', null, 'or email preferences');
select throws_ok('select queue_due_notices()', '42501', null, 'clients cannot run the scan');
select throws_ok($$ select report_failure('x') $$, '42501', null, 'or report failures');
select throws_ok('select * from prepare_email(gen_random_uuid())', '42501', null, 'or read email details');
select isnt_empty('update notifications set read_at = now() returning 1', 'a notice can be marked read');
select is(tests.told('update_published', true), 'a2', 'which marks nobody else''s');
select tests.be('b1');
select is_empty('select id from notifications', 'another client sees none');
select is_empty('update notifications set read_at = now() returning 1', 'and can mark none');
select tests.be('a2');
reset role;
update client_memberships set status = 'suspended' where user_id = '00000000-0000-0000-0000-0000000000a2';
select tests.be('a2');
select is_empty('select id from notifications', 'suspension hides them at once');
reset role;
update client_memberships set status = 'active' where user_id = '00000000-0000-0000-0000-0000000000a2';
update projects set archived_at = now() where id = '00000000-0000-0000-0000-0000000001aa';
select tests.be('a2');
select is_empty('select id from notifications', 'so does archiving the project');
reset role;
update projects set archived_at = null where id = '00000000-0000-0000-0000-0000000001aa';

-- Approvals -----------------------------------------------------------------------------------
select tests.clear();
select tests.be('c3');
select create_deliverable('00000000-0000-0000-0000-0000000004aa', '00000000-0000-0000-0000-0000000001aa',
  'Homepage', null, 'A design', null, null, null);
select is(tests.told('approval_requested'), null, 'preparing work tells nobody');
select tests.be('c2');
select submit_version((select id from deliverable_versions where deliverable_id = '00000000-0000-0000-0000-0000000004aa'));
select is(tests.told('approval_requested'), 'a1 a2', 'sending it tells the client');
select tests.be('a1');
select decide_version((select id from deliverable_versions where deliverable_id = '00000000-0000-0000-0000-0000000004aa'),
  'changes_requested', 'Bigger');
select is(tests.told('approval_requested', true), null, 'once answered, the request is read for everyone');
select is(tests.told('client_changes'), 'c2 c3', 'the lead and whoever prepared it hear the answer');
select is(tests.emailed('client_changes'), 'c2 c3', 'by email too');
select is_empty($$ select 1 from notifications where detail like '%Bigger%' or title like '%Bigger%' $$,
  'without what the client wrote');
select tests.be('c2');
select start_version('00000000-0000-0000-0000-0000000004aa', 'Bigger now', null, null, null);
select submit_version((select id from deliverable_versions where deliverable_id = '00000000-0000-0000-0000-0000000004aa' and number = 2));
select is(tests.told('new_version'), 'a1 a2', 'the client hears of a new version');
select is(tests.told('client_changes', true), null, 'and staff are no longer waiting');
select tests.be('a1');
select decide_version((select id from deliverable_versions where deliverable_id = '00000000-0000-0000-0000-0000000004aa' and number = 2),
  'approved', null);
select is(tests.told('client_approved'), 'c2 c3', 'and staff hear it was approved');

-- Milestones ----------------------------------------------------------------------------------
select tests.be('c2');
update milestones set status = 'in_progress', completion = 40 where id = '00000000-0000-0000-0000-0000000002aa';
select is(tests.told('milestone_completed'), null, 'small steps are not news');
update milestones set status = 'completed', completion = 100;
select is(tests.told('milestone_completed'), 'a1 a2', 'a finished milestone is');
select is_empty($$ select 1 from notifications where title = 'Secret' $$, 'but never a hidden one');
update milestones set status = 'in_progress', completion = 90 where id = '00000000-0000-0000-0000-0000000002aa';
select is(tests.told('milestone_completed'), null, 'reopening it takes the notice back');
reset role;
update milestones set target_date = '2030-02-10' where id = '00000000-0000-0000-0000-0000000002aa';
select is((select string_agg(distinct detail, '') from notifications where kind = 'milestone_moved'),
  '2030-02-10', 'a moved date is news');
update milestones set client_visible = false where id = '00000000-0000-0000-0000-0000000002aa';
select is(tests.told('milestone_moved'), null, 'until it is hidden');
update milestones set client_visible = true where id = '00000000-0000-0000-0000-0000000002aa';
update projects set status = 'on_hold' where id = '00000000-0000-0000-0000-0000000001aa';
select is(tests.told('project_status'), 'a1 a2', 'a change of status is news');
update projects set status = 'planning' where id = '00000000-0000-0000-0000-0000000001aa';
select results_eq($$ select detail from notifications where kind = 'project_status' $$,
  array['planning', 'planning'], 'and the newest replaces one not yet read');
update milestones set target_date = '2030-03-10' where id = '00000000-0000-0000-0000-0000000002aa';
select is(tests.told('milestone_moved'), null, 'dates in a plan still being made are not');
update projects set status = 'in_progress' where id = '00000000-0000-0000-0000-0000000001aa';

-- Tasks ---------------------------------------------------------------------------------------
select tests.be('c2');
reset role;
insert into tasks (id, project_id, milestone_id, title, assignee_id) values
  ('00000000-0000-0000-0000-0000000005aa', '00000000-0000-0000-0000-0000000001aa', '00000000-0000-0000-0000-0000000002aa', 'Draw', '00000000-0000-0000-0000-0000000000c3'),
  ('00000000-0000-0000-0000-0000000005ab', '00000000-0000-0000-0000-0000000001aa', '00000000-0000-0000-0000-0000000002aa', 'Mine', '00000000-0000-0000-0000-0000000000c2');
select tests.be('c2');
select is(tests.told('task_assigned'), 'c3', 'people hear of tasks others give them');
update tasks set title = 'Draw more' where id = '00000000-0000-0000-0000-0000000005aa';
select is((select count(*)::int from notifications where kind = 'task_assigned'), 0, 'and only theirs');
update tasks set assignee_id = null where id = '00000000-0000-0000-0000-0000000005aa';
select is(tests.told('task_assigned'), null, 'until it is taken away');

-- Drafts --------------------------------------------------------------------------------------
reset role;
insert into ai_generation_runs (id, project_id) values
  ('00000000-0000-0000-0000-0000000006aa', '00000000-0000-0000-0000-0000000001aa');
select tests.signed_out();
select save_draft('00000000-0000-0000-0000-0000000006aa', 'm', '{"title": "Robot"}', '{}');
select is(tests.told('draft_ready'), 'c2', 'the lead hears of a draft');
select is(tests.emailed('draft_ready'), 'c2', 'by email too');
select tests.be('c1');
select reject_draft((select id from ai_update_drafts where run_id = '00000000-0000-0000-0000-0000000006aa'));
select is(tests.told('draft_ready', true), null, 'until someone deals with it');

-- Preferences ---------------------------------------------------------------------------------
select tests.be('c3');
select throws_ok($$ insert into notification_preferences (user_id)
  values ('00000000-0000-0000-0000-0000000000c2') $$, '42501', null, 'staff set only their own preferences');
select throws_ok($$ insert into notification_preferences (user_id, muted)
  values ('00000000-0000-0000-0000-0000000000c3', '{anything}') $$, '23514', null, 'from the list');
insert into notification_preferences (user_id, muted)
  values ('00000000-0000-0000-0000-0000000000c3', '{work}');
select tests.be('c2');
select is_empty('select * from notification_preferences', 'nobody reads another''s');
update tasks set assignee_id = '00000000-0000-0000-0000-0000000000c3' where id = '00000000-0000-0000-0000-0000000005aa';
select is(tests.told('task_assigned'), 'c3', 'a muted kind still shows in the portal');
select is(tests.emailed('task_assigned'), null, 'but sends no email');

-- Overdue -------------------------------------------------------------------------------------
reset role;
select tests.signed_out();
update milestones set target_date = '2026-01-10' where id = '00000000-0000-0000-0000-0000000002aa';
select queue_due_notices('2026-01-10 15:59+00');
select is(tests.told('milestone_overdue'), null, 'a milestone is not late on its last day in Malaysia');
select queue_due_notices('2026-01-10 16:00+00');
select is(tests.told('milestone_overdue'), 'c1 c2', 'then the lead and super admins hear');
select queue_due_notices('2026-01-11 16:00+00');
select is((select count(*)::int from notifications where kind = 'milestone_overdue'
  and user_id = '00000000-0000-0000-0000-0000000000c2'), 1, 'once');
update milestones set target_date = '2026-01-12' where id = '00000000-0000-0000-0000-0000000002aa';
select is(tests.told('milestone_overdue', true), null, 'a new date settles it');
select queue_due_notices('2026-01-14 16:00+00');
select is(tests.told('milestone_overdue', true), 'c1 c2', 'and missing that one is news again');
delete from notifications;
update client_organisations set status = 'suspended' where id = '00000000-0000-0000-0000-00000000000a';
update milestones set target_date = '2026-01-13' where id = '00000000-0000-0000-0000-0000000002aa';
select queue_due_notices('2026-01-14 16:00+00');
select is(tests.told('milestone_overdue'), null, 'a suspended client''s work is not late');
update client_organisations set status = 'active' where id = '00000000-0000-0000-0000-00000000000a';

-- Answers due ---------------------------------------------------------------------------------
select tests.be('c2');
select start_version('00000000-0000-0000-0000-0000000004aa', 'Again', null, null, '2031-01-10');
select submit_version((select id from deliverable_versions where deliverable_id = '00000000-0000-0000-0000-0000000004aa' and number = 3));
reset role;
select tests.signed_out();
select queue_due_notices('2031-01-07 03:00+00');
select is(tests.told('approval_due'), null, 'no reminder long before');
select queue_due_notices('2031-01-08 03:00+00');
select is(tests.told('approval_due'), 'a1', 'those who may approve are reminded two days before');
update deliverable_versions set submitted_at = '2031-01-08 02:00+00' where number = 3 and deliverable_id = '00000000-0000-0000-0000-0000000004aa';
delete from notifications where kind = 'approval_due';
select queue_due_notices('2031-01-08 03:00+00');
select is(tests.told('approval_due'), null, 'but not if they have just been asked');

-- Failures and sending ------------------------------------------------------------------------
delete from notifications;
insert into processing_jobs (kind, idempotency_key) values ('ai.draft', 't1'), ('ai.draft', 't2'), ('email.send', 't3');
update processing_jobs set status = 'dead' where idempotency_key in ('t1', 't2');
select is(tests.told('system_failure'), 'c1', 'super admins hear of a failure');
select is((select count(*)::int from notifications where user_id = '00000000-0000-0000-0000-0000000000c1'), 1, 'once a day');
select is(tests.emailed('system_failure'), 'c1', 'by email');
update processing_jobs set status = 'dead' where idempotency_key = 't3';
select is((select count(*)::int from email_deliveries d join notifications n on n.id = d.notification_id
  where n.title = 'email.send'), 0, 'but not about email itself');

select is(tests.told('task_assigned'), null, 'start clean');
select tests.be('c2');
update tasks set assignee_id = '00000000-0000-0000-0000-0000000000c2' where id = '00000000-0000-0000-0000-0000000005aa';
select tests.be('c1');
select set_project_member('00000000-0000-0000-0000-0000000001aa', '00000000-0000-0000-0000-0000000000c4', 'member');
select isnt_empty('select * from email_deliveries', 'super admins see how emails are doing');
reset role;
select results_eq($$ select email, project from prepare_email(tests.delivery('project_assigned', 'c4')) $$,
  $$ values ('c4@t.test', 'Project A') $$, 'an email goes to the right person');
update processing_jobs set status = 'dead', last_error = 'refused'
  where idempotency_key = 'email.send:' || tests.delivery('project_assigned', 'c4');
select is((select status from email_deliveries where id = tests.delivery('project_assigned', 'c4')), 'failed', 'giving up is recorded');
select isnt_empty($$ select * from prepare_email(tests.delivery('project_assigned', 'c4')) $$, 'and it can be tried again');
insert into notification_preferences (user_id, muted) values ('00000000-0000-0000-0000-0000000000c4', '{work}');
select is_empty($$ select * from prepare_email(tests.delivery('project_assigned', 'c4')) $$, 'a later change of mind stops it');
select is((select status from email_deliveries where id = tests.delivery('project_assigned', 'c4')), 'skipped', 'for good');
update notification_preferences set muted = '{}';
update email_deliveries set status = 'queued' where id = tests.delivery('project_assigned', 'c4');
delete from project_members where user_id = '00000000-0000-0000-0000-0000000000c4';
select is_empty($$ select * from prepare_email(tests.delivery('project_assigned', 'c4')) $$, 'so does leaving the project');
update email_deliveries set status = 'queued' where id = tests.delivery('system_failure', 'c1');
insert into staff_members (user_id, role) values ('00000000-0000-0000-0000-0000000000b1', 'super_admin') on conflict do nothing;
update staff_members set status = 'suspended' where user_id = '00000000-0000-0000-0000-0000000000c1';
select is_empty($$ select * from prepare_email(tests.delivery('system_failure', 'c1')) $$, 'and suspension');
select tests.be('c4');
select is_empty('select id from notifications', 'someone off a project no longer sees its notices');
reset role;
update staff_members set status = 'suspended' where user_id = '00000000-0000-0000-0000-0000000000c2';
insert into ai_generation_runs (id, project_id) values
  ('00000000-0000-0000-0000-0000000006ab', '00000000-0000-0000-0000-0000000001aa');
select tests.signed_out();
select save_draft('00000000-0000-0000-0000-0000000006ab', 'm', '{"title": "Robot"}', '{}');
select is(tests.told('draft_ready'), 'b1', 'with the lead suspended, the super admins hear instead');

select * from finish();
rollback;
