begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'a@t.test'),
  ('00000000-0000-0000-0000-0000000000b1', 'b@t.test'),
  ('00000000-0000-0000-0000-0000000000c1', 'admin@t.test'),
  ('00000000-0000-0000-0000-0000000000c2', 'staff@t.test');
insert into profiles (id, email, full_name)
  select id, email, split_part(email, '@', 1) from auth.users where email like '%@t.test';
insert into client_organisations (id, name, status) values
  ('00000000-0000-0000-0000-00000000000a', 'Client A', 'active'),
  ('00000000-0000-0000-0000-00000000000b', 'Client B', 'active');
insert into client_memberships (user_id, organisation_id) values
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000a'),
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-00000000000b');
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

-- Who may create a client ---------------------------------------------------------------------
create function tests.try_create(p_email text, p_hash text) returns uuid language sql as
  $$ select public.create_client('New Co', 'Pat', p_email, p_hash, '012', 'Retail', 'secret') $$;
grant execute on function tests.try_create(text, text) to authenticated;

select tests.be('a1');
select throws_ok($$ select tests.try_create('n@t.test', repeat('1', 64)) $$, '42501', null,
  'a client cannot create clients');
select tests.be('c2', 'aal2');
select throws_ok($$ select tests.try_create('n@t.test', repeat('1', 64)) $$, '42501', null,
  'ordinary staff cannot create clients');
select tests.be('c1');
select throws_ok($$ select tests.try_create('n@t.test', repeat('1', 64)) $$, '42501', null,
  'an admin without a second factor cannot create clients');
select tests.be('c1', 'aal2');
select lives_ok($$ select tests.try_create('n@t.test', repeat('1', 64)) $$, 'an admin can');
select results_eq($$ select status from client_organisations where name = 'New Co' $$,
  array['invited'], 'a new client starts as invited');
select results_eq($$ select can_approve from invitations where email = 'n@t.test' $$,
  array[true], 'and the first person may approve work');
select throws_ok($$ select tests.try_create('a@t.test', repeat('2', 64)) $$, 'P0001', null,
  'an email that already has an account is refused');
select results_eq($$ select count(*)::int from client_organisations where name = 'New Co' $$,
  array[1], 'and leaves no half-made client behind');

-- Status rules --------------------------------------------------------------------------------
select throws_ok($$ update client_organisations set status = 'suspended' where name = 'New Co' $$,
  'P0001', null, 'a client who never joined cannot be suspended');
select throws_ok($$ update client_organisations set status = 'invited' where name = 'Client A' $$,
  'P0001', null, 'an active client cannot become invited again');
select lives_ok($$ update client_organisations set status = 'archived' where name = 'New Co' $$,
  'an unused client can be archived');
select isnt_empty($$ select 1 from invitations where email = 'n@t.test' and revoked_at is not null $$,
  'which cancels their open invitation');

-- Business profile ----------------------------------------------------------------------------
select tests.be('a1');
select lives_ok($$ select update_business_profile('A Ltd', 'Retail', null, 'https://a.test', null) $$,
  'a client can edit its own profile');
reset role;
select results_eq(
  $$ select name, status from client_organisations
     where id in ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b')
     order by id $$,
  $$ values ('A Ltd', 'active'), ('Client B', 'active') $$,
  'and nobody else''s');
update client_memberships set status = 'suspended'
  where user_id = '00000000-0000-0000-0000-0000000000a1';
select tests.be('a1');
select throws_ok($$ select update_business_profile('X', null, null, null, null) $$, '42501', null,
  'a suspended client cannot');
select tests.be('c1', 'aal2');
select throws_ok($$ select update_business_profile('X', null, null, null, null) $$, '42501', null,
  'staff cannot use the client form');

select * from finish();
rollback;
