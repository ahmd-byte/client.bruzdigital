begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

-- Two clients, one super admin, one ordinary staff member, one account with no role ----------
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'a@t.test'),
  ('00000000-0000-0000-0000-0000000000b1', 'b@t.test'),
  ('00000000-0000-0000-0000-0000000000c1', 'admin@t.test'),
  ('00000000-0000-0000-0000-0000000000c2', 'staff@t.test'),
  ('00000000-0000-0000-0000-0000000000d1', 'nobody@t.test');
insert into profiles (id, email, full_name)
  select id, email, split_part(email, '@', 1) from auth.users
  where email like '%@t.test' and email <> 'nobody@t.test';
insert into client_organisations (id, name, status) values
  ('00000000-0000-0000-0000-00000000000a', 'Client A', 'active'),
  ('00000000-0000-0000-0000-00000000000b', 'Client B', 'active');
insert into client_internal_notes (organisation_id, notes)
  values ('00000000-0000-0000-0000-00000000000a', 'private');
insert into client_memberships (user_id, organisation_id) values
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000a'),
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-00000000000b');
-- Existing local admins would hide the last-admin check. This whole file is rolled back.
alter table staff_members disable trigger keep_one_super_admin;
-- Everything here is rolled back at the end.
delete from progress_updates;
delete from project_members;
delete from staff_members;
alter table staff_members enable trigger keep_one_super_admin;
insert into staff_members (user_id, role) values
  ('00000000-0000-0000-0000-0000000000c1', 'super_admin'),
  ('00000000-0000-0000-0000-0000000000c2', 'staff');

create schema tests;
create function tests.be(p_user text, p_aal text default 'aal1') returns void
language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object(
    'sub', '00000000-0000-0000-0000-0000000000' || p_user,
    'role', 'authenticated', 'aal', p_aal)::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
grant usage on schema tests to authenticated;
grant execute on function tests.be(text, text) to authenticated;

-- Structure -----------------------------------------------------------------------------------
select is_empty(
  $$ select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity $$,
  'every public table has row security');
select is_empty(
  $$ select table_name, privilege_type from information_schema.role_table_grants
     where table_schema = 'public' and grantee = 'anon' $$,
  'anonymous visitors have no table access');
select is_empty(
  $$ select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute') $$,
  'anonymous visitors can call no function');
select is_empty(
  $$ select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and has_function_privilege('authenticated', p.oid, 'execute')
     and p.proname not in ('my_access', 'create_invitation', 'revoke_invitation',
       'create_client', 'update_business_profile', 'progress', 'my_role', 'editable',
       'project_team', 'assignable_staff', 'create_project', 'set_project_archived',
       'set_project_member', 'plan_version', 'save_milestones', 'save_template',
       'author_name', 'retry_job', 'request_draft', 'publish_draft', 'reject_draft',
       'create_deliverable', 'start_version', 'save_version', 'discard_version', 'submit_version',
       'decide_version', 'save_draft_edits') $$,
  'signed-in people can call only the listed functions');
select is_empty(
  $$ select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname in ('public', 'private') and p.prosecdef
     and not coalesce(p.proconfig::text like '%search_path=%', false) $$,
  'every elevated function pins its search path');

-- Tenant isolation ----------------------------------------------------------------------------
select tests.be('a1');
select results_eq('select name from client_organisations', array['Client A'],
  'a client sees only its own organisation');
select results_eq('select full_name from profiles', array['a'], 'a client sees only itself');
select results_eq('select count(*)::int from client_memberships', array[1],
  'a client sees only its own membership');
select is_empty('select * from client_internal_notes', 'a client never sees internal notes');
select is_empty('select * from staff_members', 'a client sees no staff records');
select is_empty('select id from invitations', 'a client sees no invitations');
select is_empty('select * from audit_logs', 'a client sees no audit log');
select is_empty(
  $$ update client_organisations set name = 'x' returning 1 $$, 'a client cannot edit organisations');
select throws_ok(
  $$ update client_memberships set organisation_id = '00000000-0000-0000-0000-00000000000b' $$,
  '42501', null, 'a client cannot move itself to another organisation');
select throws_ok(
  $$ insert into staff_members (user_id, role)
     values ('00000000-0000-0000-0000-0000000000a1', 'super_admin') $$,
  '42501', null, 'a client cannot make itself staff');
select throws_ok(
  $$ select create_invitation('staff', 'x@t.test', 'X', repeat('a', 64), p_staff_role => 'super_admin') $$,
  '42501', null, 'a client cannot invite anyone');
select is_empty(
  $$ update profiles set full_name = 'x' where id = '00000000-0000-0000-0000-0000000000b1' returning 1 $$,
  'a client cannot edit another person');
select throws_ok($$ update profiles set email = 'x@t.test' $$, '42501', null,
  'a client cannot change the stored email');
select tests.be('a1', 'aal2');
select is_empty('select * from client_internal_notes', 'a second factor gives a client nothing extra');

-- Suspension applies at once ------------------------------------------------------------------
reset role;
update client_memberships set status = 'suspended'
  where user_id = '00000000-0000-0000-0000-0000000000a1';
select tests.be('a1');
select is_empty('select * from client_organisations', 'a suspended person loses access');
select is((select my_access() ->> 'active'), 'false', 'and is told so');
reset role;
update client_memberships set status = 'active'
  where user_id = '00000000-0000-0000-0000-0000000000a1';
update client_organisations set status = 'archived' where id = '00000000-0000-0000-0000-00000000000a';
select tests.be('a1');
select is_empty('select * from client_organisations', 'an archived organisation loses access');
reset role;
update client_organisations set status = 'active' where id = '00000000-0000-0000-0000-00000000000a';

-- Staff and the second factor -----------------------------------------------------------------
select tests.be('c1');
select is_empty('select * from client_organisations', 'an admin without a second factor sees nothing');
select is_empty('select * from audit_logs', 'nor the audit log');
select throws_ok(
  $$ select create_invitation('staff', 'x@t.test', 'X', repeat('a', 64), p_staff_role => 'staff') $$,
  '42501', null, 'nor can they invite');
select tests.be('c1', 'aal2');
select results_eq(
  $$ select name from client_organisations where name in ('Client A', 'Client B') order by name $$,
  array['Client A', 'Client B'], 'an admin with a second factor sees all clients');
select isnt_empty('select * from audit_logs', 'and the audit log');
select tests.be('c2', 'aal2');
select is_empty('select * from client_organisations', 'unassigned staff see no clients');
select is_empty('select * from client_internal_notes', 'nor notes');
select is_empty('select * from audit_logs', 'nor the audit log');
select is_empty($$ update staff_members set role = 'super_admin' returning 1 $$,
  'staff cannot promote themselves');
select tests.be('d1', 'aal2');
select is((select my_access() ->> 'kind'), 'none', 'an account with no role has no access');
select is_empty('select * from client_organisations', 'and sees nothing');

-- Last super admin ----------------------------------------------------------------------------
select tests.be('c1', 'aal2');
select throws_ok(
  $$ update staff_members set status = 'suspended'
     where user_id = '00000000-0000-0000-0000-0000000000c1' $$,
  'P0001', null, 'the last super admin cannot be suspended');

-- Invitations ---------------------------------------------------------------------------------
select lives_ok(
  $$ select create_invitation('client', ' NOBODY@t.test ', 'Nobody', repeat('1', 64),
     '00000000-0000-0000-0000-00000000000a') $$, 'an admin can invite');
select throws_ok('select token_hash from invitations', '42501', null, 'token hashes are unreadable');
select throws_ok(
  $$ select create_invitation('client', 'a@t.test', 'A', repeat('2', 64),
     '00000000-0000-0000-0000-00000000000a') $$,
  'P0001', null, 'an existing account cannot be invited again');
select lives_ok(
  $$ select create_invitation('client', 'nobody@t.test', 'Nobody', repeat('3', 64),
     '00000000-0000-0000-0000-00000000000a') $$, 'an invitation can be resent');
select throws_ok($$ select accept_invitation(repeat('3', 64),
  '00000000-0000-0000-0000-0000000000d1', 'N') $$, '42501', null,
  'nobody signed in can call the acceptance function directly');
reset role;
select is(find_invitation(repeat('1', 64)), null, 'resending cancels the older link');
select isnt(find_invitation(repeat('3', 64)), null, 'the newer link works');
select is(accept_invitation(repeat('3', 64), '00000000-0000-0000-0000-0000000000b1', 'B'), false,
  'a link cannot be used by a different email');
update invitations set expires_at = now() - interval '1 second' where token_hash = repeat('3', 64);
select is(accept_invitation(repeat('3', 64), '00000000-0000-0000-0000-0000000000d1', 'N'), false,
  'an expired link is refused');
update invitations set expires_at = now() + interval '1 day' where token_hash = repeat('3', 64);
update client_organisations set status = 'suspended' where id = '00000000-0000-0000-0000-00000000000a';
select is(accept_invitation(repeat('3', 64), '00000000-0000-0000-0000-0000000000d1', 'N'), false,
  'a link to a suspended client is refused');
update client_organisations set status = 'active' where id = '00000000-0000-0000-0000-00000000000a';
select is(accept_invitation(repeat('3', 64), '00000000-0000-0000-0000-0000000000d1', 'N'), true,
  'a valid link works');
select is(accept_invitation(repeat('3', 64), '00000000-0000-0000-0000-0000000000d1', 'N'), false,
  'and only once');
select tests.be('d1');
select results_eq('select name from client_organisations', array['Client A'],
  'the new person lands in the invited organisation');

-- Audit ---------------------------------------------------------------------------------------
reset role;
select isnt_empty(
  $$ select 1 from audit_logs where action = 'client_organisations.update'
     and entity_id = '00000000-0000-0000-0000-00000000000a'
     and details -> 'status' ->> 'to' = 'archived' $$, 'status changes are audited');
select isnt_empty(
  $$ select 1 from audit_logs where action = 'invitations.insert'
     and actor_id = '00000000-0000-0000-0000-0000000000c1' $$, 'with who did it');
select is_empty(
  $$ select 1 from audit_logs where details::text like '%' || repeat('3', 64) || '%'
     or details::text like '%@t.test%' $$, 'without token hashes or email addresses');
select throws_ok('delete from audit_logs', '42501', null, 'the log cannot be deleted');
select throws_ok($$ update audit_logs set action = 'x' $$, '42501', null, 'or edited');

-- Rate limit ----------------------------------------------------------------------------------
select is(take_rate_limit('t', 2, 60), true, 'first try');
select is(take_rate_limit('t', 2, 60), true, 'second try');
select is(take_rate_limit('t', 2, 60), false, 'third is refused');
update private.rate_limits set window_started_at = now() - interval '61 seconds' where key = 't';
select is(take_rate_limit('t', 2, 60), true, 'allowed again after the window');

-- The server must not rely on Supabase's defaults, which differ between projects.
reset role;
select is_empty(
  $$ select c.relname from pg_class c
     where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
       and c.relname <> 'audit_logs'
       and exists (select 1 from unnest(array['select', 'insert', 'update', 'delete']) p (name)
         where not has_table_privilege('service_role', c.oid, p.name)) $$,
  'the server can use every table');
select ok(not has_table_privilege('service_role', 'public.audit_logs', 'insert')
  and not has_table_privilege('service_role', 'public.audit_logs', 'update')
  and not has_table_privilege('service_role', 'public.audit_logs', 'delete'),
  'but cannot alter the audit log');

select * from finish();
rollback;
