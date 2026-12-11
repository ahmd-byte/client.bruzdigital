-- Identity, tenancy, invitations and audit. Design: ARCHITECTURE.md sections 4-5.

-- Deny by default ----------------------------------------------------------------------------
revoke all on all tables in schema public from anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from anon, authenticated;
alter default privileges revoke execute on functions from public;

-- Not exposed through the API.
create schema private;
grant usage on schema private to authenticated, service_role;

-- Tables -------------------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id),
  email text not null unique check (email = lower(email)),
  full_name text not null check (length(btrim(full_name)) between 1 and 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.staff_members (
  user_id uuid primary key references public.profiles (id),
  role text not null check (role in ('super_admin', 'staff')),
  job_title text check (length(job_title) <= 120),
  status text not null default 'active' check (status in ('active', 'suspended')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.client_organisations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 160),
  industry text check (length(industry) <= 120),
  description text check (length(description) <= 2000),
  website text check (website ~ '^https?://' and length(website) <= 300),
  objectives text check (length(objectives) <= 2000),
  status text not null default 'invited'
    check (status in ('invited', 'active', 'suspended', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Row security cannot hide columns, so anything a client must not see lives here instead.
create table public.client_internal_notes (
  organisation_id uuid primary key references public.client_organisations (id),
  contact_name text check (length(contact_name) <= 120),
  contact_phone text check (length(contact_phone) <= 40),
  notes text check (length(notes) <= 5000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- One account belongs to one client organisation.
create table public.client_memberships (
  user_id uuid primary key references public.profiles (id),
  organisation_id uuid not null references public.client_organisations (id),
  can_approve boolean not null default false,
  status text not null default 'active' check (status in ('active', 'suspended')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.client_memberships (organisation_id);

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('client', 'staff')),
  email text not null check (email = lower(email) and email like '%_@_%'),
  full_name text not null check (length(btrim(full_name)) between 1 and 120),
  organisation_id uuid references public.client_organisations (id),
  can_approve boolean not null default false,
  staff_role text check (staff_role in ('super_admin', 'staff')),
  job_title text check (length(job_title) <= 120),
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz not null,
  accepted_at timestamptz,
  accepted_by uuid references public.profiles (id),
  revoked_at timestamptz,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  check (
    (kind = 'client' and organisation_id is not null and staff_role is null)
    or (kind = 'staff' and organisation_id is null and staff_role is not null)
  ),
  check (accepted_at is null or revoked_at is null)
);
create unique index invitations_one_open_per_email on public.invitations (email)
  where accepted_at is null and revoked_at is null;
create index on public.invitations (organisation_id);
create index on public.invitations (accepted_by);
create index on public.invitations (created_by);

create table public.audit_logs (
  id bigint generated always as identity primary key,
  occurred_at timestamptz not null default now(),
  actor_id uuid,
  action text not null,
  entity_id uuid,
  organisation_id uuid,
  details jsonb not null default '{}'
);
create index on public.audit_logs (occurred_at desc);
create index on public.audit_logs (organisation_id, occurred_at desc);

create table private.rate_limits (
  key text primary key,
  window_started_at timestamptz not null default now(),
  hits integer not null default 1
);

-- Access helpers. They read live tables, so suspension applies on the next query. ------------
create function private.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2' and exists (
    select 1 from public.staff_members s
    where s.user_id = auth.uid() and s.status = 'active'
  );
$$;

create function private.is_super_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2' and exists (
    select 1 from public.staff_members s
    where s.user_id = auth.uid() and s.status = 'active' and s.role = 'super_admin'
  );
$$;

-- The caller's own organisation, or null when either the person or the organisation is inactive.
create function private.my_organisation_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select m.organisation_id
  from public.client_memberships m
  join public.client_organisations o on o.id = m.organisation_id
  where m.user_id = auth.uid() and m.status = 'active' and o.status = 'active';
$$;

grant execute on function
  private.is_staff(), private.is_super_admin(), private.my_organisation_id()
  to authenticated;

-- Row security -------------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.staff_members enable row level security;
alter table public.client_organisations enable row level security;
alter table public.client_internal_notes enable row level security;
alter table public.client_memberships enable row level security;
alter table public.invitations enable row level security;
alter table public.audit_logs enable row level security;
alter table private.rate_limits enable row level security;

grant select on public.profiles to authenticated;
grant update (full_name) on public.profiles to authenticated;
create policy "read own profile, or all as super admin" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or (select private.is_super_admin()));
create policy "update own name" on public.profiles
  for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

grant select on public.staff_members to authenticated;
grant update (role, job_title, status) on public.staff_members to authenticated;
create policy "read own staff record, or all as super admin" on public.staff_members
  for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_super_admin()));
create policy "super admin manages staff" on public.staff_members
  for update to authenticated
  using ((select private.is_super_admin())) with check ((select private.is_super_admin()));

grant select on public.client_organisations to authenticated;
grant insert (name, industry, description, website, objectives),
  update (name, industry, description, website, objectives, status)
  on public.client_organisations to authenticated;
create policy "read own organisation, or all as super admin" on public.client_organisations
  for select to authenticated
  using (id = (select private.my_organisation_id()) or (select private.is_super_admin()));
create policy "super admin creates organisations" on public.client_organisations
  for insert to authenticated with check ((select private.is_super_admin()));
create policy "super admin edits organisations" on public.client_organisations
  for update to authenticated
  using ((select private.is_super_admin())) with check ((select private.is_super_admin()));

grant select on public.client_internal_notes to authenticated;
grant insert (organisation_id, contact_name, contact_phone, notes),
  update (contact_name, contact_phone, notes)
  on public.client_internal_notes to authenticated;
create policy "super admin only" on public.client_internal_notes
  for all to authenticated
  using ((select private.is_super_admin())) with check ((select private.is_super_admin()));

grant select on public.client_memberships to authenticated;
grant update (can_approve, status) on public.client_memberships to authenticated;
create policy "read own membership, or all as super admin" on public.client_memberships
  for select to authenticated
  using (
    (user_id = (select auth.uid()) and organisation_id = (select private.my_organisation_id()))
    or (select private.is_super_admin())
  );
create policy "super admin manages memberships" on public.client_memberships
  for update to authenticated
  using ((select private.is_super_admin())) with check ((select private.is_super_admin()));

-- token_hash is deliberately not granted to anyone signed in.
grant select (id, kind, email, full_name, organisation_id, can_approve, staff_role, job_title,
  expires_at, accepted_at, accepted_by, revoked_at, created_by, created_at)
  on public.invitations to authenticated;
create policy "super admin reads invitations" on public.invitations
  for select to authenticated using ((select private.is_super_admin()));

grant select on public.audit_logs to authenticated;
create policy "super admin reads audit log" on public.audit_logs
  for select to authenticated using ((select private.is_super_admin()));

-- Housekeeping triggers ----------------------------------------------------------------------
create function private.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger touch before update on public.profiles
  for each row execute function private.touch_updated_at();
create trigger touch before update on public.staff_members
  for each row execute function private.touch_updated_at();
create trigger touch before update on public.client_organisations
  for each row execute function private.touch_updated_at();
create trigger touch before update on public.client_internal_notes
  for each row execute function private.touch_updated_at();
create trigger touch before update on public.client_memberships
  for each row execute function private.touch_updated_at();

create function private.keep_one_super_admin() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.role = 'super_admin' and old.status = 'active'
    and (tg_op = 'DELETE' or new.role <> 'super_admin' or new.status <> 'active') then
    -- Serialise, so two admins cannot remove each other at the same moment.
    perform pg_advisory_xact_lock(hashtext('keep_one_super_admin'));
    if not exists (
      select 1 from public.staff_members s
      where s.user_id <> old.user_id and s.role = 'super_admin' and s.status = 'active'
    ) then
      raise exception 'At least one active super admin is required' using errcode = 'P0001';
    end if;
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end $$;

create trigger keep_one_super_admin before update or delete on public.staff_members
  for each row execute function private.keep_one_super_admin();

-- Audit --------------------------------------------------------------------------------------
-- Arguments are the only columns whose values may be copied into the log, so personal details
-- and token hashes stay out of it.
create function private.audit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_old jsonb := '{}';
  v_new jsonb := '{}';
  v_row jsonb;
  v_changes jsonb := '{}';
  v_col text;
begin
  if tg_op <> 'INSERT' then
    v_old := to_jsonb(old);
  end if;
  if tg_op <> 'DELETE' then
    v_new := to_jsonb(new);
  end if;
  v_row := case when tg_op = 'DELETE' then v_old else v_new end;

  foreach v_col in array tg_argv loop
    if v_old -> v_col is distinct from v_new -> v_col then
      v_changes := v_changes || jsonb_build_object(
        v_col, jsonb_build_object('from', v_old -> v_col, 'to', v_new -> v_col));
    end if;
  end loop;

  if tg_op = 'UPDATE' and v_changes = '{}' then
    return null;
  end if;

  insert into public.audit_logs (actor_id, action, entity_id, organisation_id, details)
  values (
    coalesce(auth.uid(), nullif(current_setting('app.actor_id', true), '')::uuid),
    tg_table_name || '.' || lower(tg_op),
    coalesce(v_row ->> 'id', v_row ->> 'user_id')::uuid,
    case when tg_table_name = 'client_organisations' then (v_row ->> 'id')::uuid
      else (v_row ->> 'organisation_id')::uuid end,
    v_changes
  );
  return null;
end $$;

create trigger audit after insert or update or delete on public.staff_members
  for each row execute function private.audit('role', 'status');
create trigger audit after insert or update or delete on public.client_organisations
  for each row execute function private.audit('status');
create trigger audit after insert or update or delete on public.client_memberships
  for each row execute function private.audit('status', 'can_approve');
create trigger audit after insert or update or delete on public.invitations
  for each row execute function private.audit(
    'kind', 'staff_role', 'expires_at', 'accepted_at', 'revoked_at');

create function private.refuse_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'The audit log cannot be changed' using errcode = '42501';
end $$;

create trigger append_only before update or delete or truncate on public.audit_logs
  for each statement execute function private.refuse_change();

-- API functions ------------------------------------------------------------------------------
-- Who is signed in and what may they enter. Works for suspended people, so they can be told why.
create function public.my_access() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select jsonb_build_object(
        'kind', 'staff', 'name', p.full_name, 'role', s.role,
        'active', s.status = 'active',
        'mfa', coalesce(auth.jwt() ->> 'aal', '') = 'aal2')
      from public.staff_members s join public.profiles p on p.id = s.user_id
      where s.user_id = auth.uid()),
    (select jsonb_build_object(
        'kind', 'client', 'name', p.full_name, 'organisation', o.name,
        'active', m.status = 'active' and o.status = 'active')
      from public.client_memberships m
      join public.profiles p on p.id = m.user_id
      join public.client_organisations o on o.id = m.organisation_id
      where m.user_id = auth.uid()),
    '{"kind": "none"}'::jsonb);
$$;
grant execute on function public.my_access() to authenticated;

-- Creating an invitation replaces any open one for the same address, so old links stop working.
create function public.create_invitation(
  p_kind text, p_email text, p_full_name text, p_token_hash text,
  p_organisation_id uuid default null, p_can_approve boolean default false,
  p_staff_role text default null, p_job_title text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_email text := lower(btrim(p_email));
  v_id uuid;
begin
  if not (private.is_super_admin() or coalesce(auth.role(), '') = 'service_role') then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if exists (select 1 from public.profiles where email = v_email) then
    raise exception 'That email already has an account' using errcode = 'P0001';
  end if;
  if p_kind = 'client' and not exists (
    select 1 from public.client_organisations
    where id = p_organisation_id and status in ('invited', 'active')
  ) then
    raise exception 'That client cannot be invited' using errcode = 'P0001';
  end if;

  perform pg_advisory_xact_lock(hashtext('invitation:' || v_email));
  update public.invitations set revoked_at = now()
    where email = v_email and accepted_at is null and revoked_at is null;

  insert into public.invitations (kind, email, full_name, organisation_id, can_approve,
    staff_role, job_title, token_hash, expires_at, created_by)
  values (p_kind, v_email, btrim(p_full_name), p_organisation_id, p_can_approve,
    p_staff_role, p_job_title, p_token_hash, now() + interval '7 days', auth.uid())
  returning id into v_id;
  return v_id;
end $$;
grant execute on function public.create_invitation(
  text, text, text, text, uuid, boolean, text, text) to authenticated, service_role;

create function public.revoke_invitation(p_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_super_admin() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  update public.invitations set revoked_at = now()
    where id = p_id and accepted_at is null and revoked_at is null;
  return found;
end $$;
grant execute on function public.revoke_invitation(uuid) to authenticated;

-- Server only: the functions below trust their caller and must never be granted to users. -----

-- orphanUserId finds an account left behind if an earlier attempt stopped half way.
create function public.find_invitation(p_token_hash text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'email', i.email, 'fullName', i.full_name, 'kind', i.kind, 'organisation', o.name,
    'orphanUserId', (
      select u.id from auth.users u
      where lower(u.email) = i.email
        and not exists (select 1 from public.profiles p where p.id = u.id)
      limit 1))
  from public.invitations i
  left join public.client_organisations o on o.id = i.organisation_id
  where i.token_hash = p_token_hash and i.accepted_at is null and i.revoked_at is null
    and i.expires_at > now()
    and (o.id is null or o.status in ('invited', 'active'));
$$;

create function public.accept_invitation(p_token_hash text, p_user_id uuid, p_full_name text)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  inv public.invitations;
begin
  -- The row lock makes this single use even if two requests arrive together.
  select i.* into inv from public.invitations i
  left join public.client_organisations o on o.id = i.organisation_id
  where i.token_hash = p_token_hash and i.accepted_at is null and i.revoked_at is null
    and i.expires_at > now()
    and (o.id is null or o.status in ('invited', 'active'))
  for update of i;

  if not found or not exists (
    select 1 from auth.users u where u.id = p_user_id and lower(u.email) = inv.email
  ) then
    return false;
  end if;

  perform set_config('app.actor_id', p_user_id::text, true);
  insert into public.profiles (id, email, full_name)
    values (p_user_id, inv.email, btrim(p_full_name));
  update public.invitations set accepted_at = now(), accepted_by = p_user_id where id = inv.id;

  if inv.kind = 'staff' then
    insert into public.staff_members (user_id, role, job_title)
      values (p_user_id, inv.staff_role, inv.job_title);
  else
    insert into public.client_memberships (user_id, organisation_id, can_approve)
      values (p_user_id, inv.organisation_id, inv.can_approve);
    update public.client_organisations set status = 'active'
      where id = inv.organisation_id and status = 'invited';
  end if;
  return true;
end $$;

-- Counts an attempt and says whether it is allowed.
create function public.take_rate_limit(p_key text, p_max integer, p_window_seconds integer)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_hits integer;
begin
  delete from private.rate_limits where window_started_at < now() - interval '1 day';
  insert into private.rate_limits as r (key) values (p_key)
  on conflict (key) do update set
    hits = case when r.window_started_at < now() - make_interval(secs => p_window_seconds)
      then 1 else r.hits + 1 end,
    window_started_at = case
      when r.window_started_at < now() - make_interval(secs => p_window_seconds)
      then now() else r.window_started_at end
  returning hits into v_hits;
  return v_hits <= p_max;
end $$;

grant execute on function
  public.find_invitation(text), public.accept_invitation(text, uuid, text),
  public.take_rate_limit(text, integer, integer)
  to service_role;
revoke insert, update, delete, truncate on public.audit_logs from service_role;
