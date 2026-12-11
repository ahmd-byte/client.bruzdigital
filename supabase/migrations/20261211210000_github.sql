-- GitHub activity and background jobs. Design: ARCHITECTURE.md sections 7-8.

-- A repository serves one project, so one client's work can never appear under another.
create table public.project_repositories (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id),
  full_name text not null unique
    check (full_name ~ '^[a-z0-9][a-z0-9-]{0,38}/[a-z0-9._-]{1,100}$'),
  -- Learned from the first signed event. Names can be given up and taken by someone else; this
  -- cannot.
  github_id bigint unique,
  -- Empty means the repository's default branch.
  branches text[] not null default '{}'
    check (cardinality(branches) <= 10 and array_position(branches, null) is null),
  last_event_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.project_repositories (project_id);

create table public.github_events (
  id uuid primary key default gen_random_uuid(),
  -- The signature covers the body but not the delivery ID, so a copied request could arrive under
  -- a new ID. Remembering both stops it.
  delivery_id text not null unique,
  body_hash text not null unique,
  project_id uuid not null references public.projects (id),
  repository_id uuid references public.project_repositories (id) on delete set null,
  event text not null,
  -- Already cut down, but not yet redacted. Emptied once processed, and never shown to anyone.
  items jsonb,
  received_at timestamptz not null default now(),
  processed_at timestamptz
);
create index on public.github_events (project_id);
create index on public.github_events (repository_id);

-- Evidence that work happened; never that it is finished.
create table public.github_activity (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.github_events (id) on delete cascade,
  position integer not null,
  project_id uuid not null references public.projects (id),
  kind text not null check (kind in ('commit', 'pr_opened', 'pr_merged', 'pr_closed',
    'issue_opened', 'issue_closed', 'release', 'deployed', 'deploy_failed')),
  title text not null check (length(title) between 1 and 200),
  number integer,
  branch text,
  happened_at timestamptz not null,
  unique (event_id, position)
);
create index on public.github_activity (project_id, happened_at desc);

create table public.processing_jobs (
  id uuid primary key default gen_random_uuid(),
  kind text not null,
  payload jsonb not null default '{}',
  idempotency_key text not null unique,
  status text not null default 'queued' check (status in ('queued', 'running', 'done', 'dead')),
  attempts integer not null default 0,
  run_after timestamptz not null default now(),
  locked_until timestamptz,
  -- A short code, never a message that could contain someone's data.
  last_error text check (length(last_error) <= 200),
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
create index on public.processing_jobs (run_after) where status in ('queued', 'running');
create index on public.processing_jobs (status);

-- Row security -------------------------------------------------------------------------------
alter table public.project_repositories enable row level security;
alter table public.github_events enable row level security;
alter table public.github_activity enable row level security;
alter table public.processing_jobs enable row level security;

grant select, delete on public.project_repositories to authenticated;
grant insert (project_id, full_name, branches) on public.project_repositories to authenticated;
grant update (branches) on public.project_repositories to authenticated;
create policy "staff on the project read" on public.project_repositories
  for select to authenticated using (private.project_role(project_id) is not null);
create policy "super admin connects" on public.project_repositories
  for insert to authenticated
  with check ((select private.is_super_admin()) and private.project_open(project_id));
create policy "super admin changes" on public.project_repositories
  for update to authenticated
  using ((select private.is_super_admin())) with check ((select private.is_super_admin()));
create policy "super admin disconnects" on public.project_repositories
  for delete to authenticated using ((select private.is_super_admin()));

grant select on public.github_activity to authenticated;
create policy "staff on the project read" on public.github_activity
  for select to authenticated using (private.project_role(project_id) is not null);

grant select on public.processing_jobs to authenticated;
create policy "super admin reads" on public.processing_jobs
  for select to authenticated using ((select private.is_super_admin()));
-- github_events has no grants: only the server reads it.

create trigger audit after insert or update or delete on public.project_repositories
  for each row execute function private.audit('full_name', 'branches');

create function public.retry_job(p_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_super_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  update public.processing_jobs
    set status = 'queued', attempts = 0, run_after = now(), finished_at = null
    where id = p_id and status = 'dead';
  return found;
end $$;
grant execute on function public.retry_job(uuid) to authenticated;

-- Server only: the functions below trust their caller and must never be granted to users. -----

-- Stores an event once and queues its processing. The caller has verified the signature.
create function public.ingest_github_event(
  p_delivery text, p_hash text, p_event text, p_github_id bigint, p_repository text,
  p_default_branch text, p_branch text, p_items jsonb
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_repo public.project_repositories;
  v_event uuid;
begin
  select * into v_repo from public.project_repositories
    where github_id = p_github_id or (github_id is null and full_name = lower(p_repository))
    order by github_id nulls last limit 1 for update;
  if v_repo.id is null then
    return 'unknown';
  end if;
  if not exists (
    select 1 from public.projects p
    join public.client_organisations o on o.id = p.organisation_id
    where p.id = v_repo.project_id and p.archived_at is null
      and o.status not in ('suspended', 'archived')
  ) then
    return 'paused';
  end if;
  if jsonb_array_length(p_items) = 0 or (p_branch is not null and not p_branch = any (
    case when v_repo.branches = '{}' then array[p_default_branch] else v_repo.branches end))
  then
    return 'ignored';
  end if;

  insert into public.github_events
    (delivery_id, body_hash, project_id, repository_id, event, items)
    values (p_delivery, p_hash, v_repo.project_id, v_repo.id, p_event, p_items)
    on conflict do nothing returning id into v_event;
  if v_event is null then
    return 'duplicate';
  end if;
  update public.project_repositories
    set github_id = p_github_id, last_event_at = now() where id = v_repo.id;
  insert into public.processing_jobs (kind, payload, idempotency_key)
    values ('github.process', jsonb_build_object('event', v_event), 'github.process:' || v_event);
  return 'queued';
end $$;

-- Safe to run twice.
create function public.save_github_activity(p_event uuid, p_items jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.github_activity
    (event_id, position, project_id, kind, title, number, branch, happened_at)
  select e.id, i.position, e.project_id, i.item ->> 'kind', i.item ->> 'title',
    (i.item ->> 'number')::integer, i.item ->> 'branch', (i.item ->> 'at')::timestamptz
  from public.github_events e,
    jsonb_array_elements(p_items) with ordinality as i (item, position)
  where e.id = p_event and e.processed_at is null
  on conflict do nothing;
  update public.github_events set items = null, processed_at = now()
    where id = p_event and processed_at is null;
end $$;

-- Takes jobs that are due, or whose last worker vanished, and leases them to the caller.
create function public.claim_jobs(p_limit integer, p_lease_seconds integer)
returns table (id uuid, kind text, payload jsonb, attempts integer)
language plpgsql security definer set search_path = '' as $$
begin
  update public.processing_jobs j
    set status = 'dead', finished_at = now(), last_error = 'worker stopped'
    where j.status = 'running' and j.locked_until < now() and j.attempts >= 5;
  return query
  update public.processing_jobs j
    set status = 'running', attempts = j.attempts + 1,
      locked_until = now() + make_interval(secs => p_lease_seconds)
    where j.id in (
      select d.id from public.processing_jobs d
      where (d.status = 'queued' and d.run_after <= now())
        or (d.status = 'running' and d.locked_until < now())
      order by d.run_after limit p_limit for update skip locked)
    returning j.id, j.kind, j.payload, j.attempts;
end $$;

-- A null error means success. The attempt number shows the caller still holds the lease.
create function public.finish_job(p_id uuid, p_attempt integer, p_error text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.processing_jobs set
    status = case when p_error is null then 'done' when attempts >= 5 then 'dead'
      else 'queued' end,
    finished_at = case when p_error is null or attempts >= 5 then now() end,
    -- About 30s, 1m, 2m, 4m, each varied so failures do not all retry together.
    run_after = case when p_error is null then run_after
      else now() + make_interval(secs => 30 * 2 ^ (attempts - 1) * (0.5 + random())) end,
    last_error = left(p_error, 200),
    locked_until = null
  where id = p_id and status = 'running' and attempts = p_attempt;
  return found;
end $$;

grant execute on function
  public.ingest_github_event(text, text, text, bigint, text, text, text, jsonb),
  public.save_github_activity(uuid, jsonb), public.claim_jobs(integer, integer),
  public.finish_job(uuid, integer, text) to service_role;
