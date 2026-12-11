-- AI-drafted updates. A draft reaches a client only when a person publishes it.
-- Design: ARCHITECTURE.md section 9.

-- No row means off. Kept apart from projects, which clients read in full.
create table public.project_ai_settings (
  project_id uuid primary key references public.projects (id),
  enabled boolean not null default false,
  frequency text not null default 'daily'
    check (frequency in ('manual', 'daily', 'weekly', 'activity')),
  updated_at timestamptz not null default now()
);

-- One request for a draft, whether or not it produced one.
create table public.ai_generation_runs (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id),
  requested_by uuid references public.profiles (id),
  note text check (length(note) <= 2000),
  status text not null default 'queued' check (status in ('queued', 'drafted', 'failed')),
  -- A short code, never someone's words.
  error text check (length(error) <= 200),
  -- Exactly what the AI was shown, after redaction.
  evidence jsonb,
  input_hash text,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
create index on public.ai_generation_runs (project_id, created_at desc);
create index on public.ai_generation_runs (requested_by);
create unique index ai_runs_one_waiting on public.ai_generation_runs (project_id)
  where status = 'queued';
create unique index ai_runs_same_input on public.ai_generation_runs (project_id, input_hash)
  where status = 'drafted';

create table public.ai_calls (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.ai_generation_runs (id),
  purpose text not null check (purpose in ('draft', 'review')),
  model text not null,
  -- Held back from the day's budget before the call. The real cost replaces it afterwards; if
  -- that is never learned, the reservation stands.
  reserved_usd numeric(10, 6) not null check (reserved_usd >= 0),
  cost_usd numeric(10, 6) check (cost_usd >= 0),
  input_tokens integer,
  output_tokens integer,
  error text check (length(error) <= 200),
  started_at timestamptz not null default now(),
  finished_at timestamptz
);
create index on public.ai_calls (run_id);
create index on public.ai_calls (started_at);

create table public.ai_update_drafts (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null unique references public.ai_generation_runs (id),
  project_id uuid not null references public.projects (id),
  model text not null,
  -- What the AI wrote, and what the checks said. Never changed, so edits can be compared with it.
  output jsonb not null,
  concerns text[] not null default '{}',
  status text not null default 'pending'
    check (status in ('pending', 'published', 'rejected', 'superseded')),
  reviewed_by uuid references public.profiles (id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (id, project_id)
);
create index on public.ai_update_drafts (project_id, created_at desc);
create index on public.ai_update_drafts (reviewed_by);
create unique index ai_drafts_one_pending on public.ai_update_drafts (project_id)
  where status = 'pending';

-- A draft can be published at most once, and only to its own project.
alter table public.progress_updates add column source_draft_id uuid unique;
alter table public.progress_updates add foreign key (source_draft_id, project_id)
  references public.ai_update_drafts (id, project_id);
create index on public.progress_updates (source_draft_id, project_id);

-- Row security -------------------------------------------------------------------------------
alter table public.project_ai_settings enable row level security;
alter table public.ai_generation_runs enable row level security;
alter table public.ai_calls enable row level security;
alter table public.ai_update_drafts enable row level security;

grant select on public.project_ai_settings to authenticated;
grant insert (project_id, enabled, frequency), update (project_id, enabled, frequency)
  on public.project_ai_settings to authenticated;
create policy "staff on the project read" on public.project_ai_settings
  for select to authenticated using (private.project_role(project_id) is not null);
create policy "super admin adds" on public.project_ai_settings
  for insert to authenticated
  with check ((select private.is_super_admin()) and private.project_open(project_id));
create policy "super admin changes" on public.project_ai_settings
  for update to authenticated
  using ((select private.is_super_admin()) and private.project_open(project_id))
  with check ((select private.is_super_admin()) and private.project_open(project_id));

grant select on public.ai_generation_runs, public.ai_update_drafts, public.ai_calls
  to authenticated;
create policy "staff on the project read" on public.ai_generation_runs
  for select to authenticated using (private.project_role(project_id) is not null);
create policy "staff on the project read" on public.ai_update_drafts
  for select to authenticated using (private.project_role(project_id) is not null);
create policy "super admin reads" on public.ai_calls
  for select to authenticated using ((select private.is_super_admin()));

-- Triggers -----------------------------------------------------------------------------------
create trigger touch before update on public.project_ai_settings
  for each row execute function private.touch_updated_at();
create trigger audit after insert or update or delete on public.project_ai_settings
  for each row execute function private.audit('enabled', 'frequency');
create trigger audit after update on public.ai_update_drafts
  for each row execute function private.audit('status');

create function private.keep_draft_output() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'a draft''s words never change' using errcode = '42501';
end $$;
create trigger keep_output before update on public.ai_update_drafts
  for each row when (old.output is distinct from new.output
    or old.concerns is distinct from new.concerns or old.model is distinct from new.model)
  execute function private.keep_draft_output();

-- Helpers ------------------------------------------------------------------------------------
-- Switched on, for an open project of a client in good standing.
create function private.ai_allowed(p_project uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.project_ai_settings s
    join public.projects p on p.id = s.project_id
    join public.client_organisations o on o.id = p.organisation_id
    where s.project_id = p_project and s.enabled and p.archived_at is null
      and o.status not in ('suspended', 'archived'));
$$;

create function private.queue_run(p_project uuid, p_user uuid, p_note text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_run uuid;
begin
  -- A run whose job has given up would otherwise block the next one.
  update public.ai_generation_runs r
    set status = 'failed', error = 'stopped', finished_at = now()
    where r.project_id = p_project and r.status = 'queued' and not exists (
      select 1 from public.processing_jobs j
      where j.idempotency_key = 'ai.draft:' || r.id and j.status in ('queued', 'running'));
  insert into public.ai_generation_runs (project_id, requested_by, note)
    values (p_project, p_user, p_note) on conflict do nothing returning id into v_run;
  if v_run is not null then
    insert into public.processing_jobs (kind, payload, idempotency_key)
      values ('ai.draft', jsonb_build_object('run', v_run), 'ai.draft:' || v_run);
  end if;
  return v_run;
end $$;

-- API functions ------------------------------------------------------------------------------
-- Anyone on the project may ask for a draft; only leads may publish one.
create function public.request_draft(p_project uuid, p_note text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_run uuid;
begin
  if private.project_role(p_project) is null then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if not private.ai_allowed(p_project) then
    raise exception 'AI drafts are switched off for this project' using errcode = 'P0001';
  end if;
  v_run := private.queue_run(p_project, auth.uid(), nullif(btrim(p_note), ''));
  if v_run is null then
    raise exception 'A draft is already being written' using errcode = 'P0001';
  end if;
  return v_run;
end $$;

-- One transaction, so a draft is never half published.
create function public.publish_draft(
  p_draft uuid, p_title text, p_summary text, p_milestone uuid,
  p_done text, p_doing text, p_planned text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_draft public.ai_update_drafts;
  v_update uuid;
begin
  select * into v_draft from public.ai_update_drafts where id = p_draft for update;
  if v_draft.id is null or not private.can_edit_project(v_draft.project_id) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if v_draft.status <> 'pending' then
    raise exception 'This draft is no longer waiting for review. Reload the page'
      using errcode = 'P0001';
  end if;
  insert into public.progress_updates (project_id, organisation_id, milestone_id, title, summary,
      done, doing, planned, source_draft_id)
    select p.id, p.organisation_id, p_milestone, p_title, p_summary, p_done, p_doing, p_planned,
      p_draft
    from public.projects p where p.id = v_draft.project_id
    returning id into v_update;
  update public.ai_update_drafts
    set status = 'published', reviewed_by = auth.uid(), reviewed_at = now()
    where id = p_draft;
  return v_update;
end $$;

create function public.reject_draft(p_draft uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_project uuid;
begin
  select project_id into v_project from public.ai_update_drafts where id = p_draft for update;
  if v_project is null or not private.can_edit_project(v_project) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  update public.ai_update_drafts
    set status = 'rejected', reviewed_by = auth.uid(), reviewed_at = now()
    where id = p_draft and status = 'pending';
  return found;
end $$;

grant execute on function public.request_draft(uuid, text),
  public.publish_draft(uuid, text, text, uuid, text, text, text), public.reject_draft(uuid)
  to authenticated;

-- Server only: the functions below trust their caller and must never be granted to users. -----

-- Asked again just before the AI is, in case it was switched off meanwhile.
create function public.ai_allowed(p_project uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.ai_allowed(p_project);
$$;

-- Sets money aside for a call. Returns no ID, and why, when it may not be made.
create function public.start_ai_call(
  p_run uuid, p_purpose text, p_model text, p_reserve numeric, p_daily numeric,
  p_concurrent integer
) returns table (id uuid, refused text)
language plpgsql security definer set search_path = '' as $$
declare
  v_spent numeric;
  v_open integer;
  v_id uuid;
begin
  -- One at a time, so two calls cannot both take the last of the budget.
  perform pg_advisory_xact_lock(hashtext('ai_budget'));
  select coalesce(sum(coalesce(c.cost_usd, c.reserved_usd)), 0) into v_spent
    from public.ai_calls c
    where c.started_at >= date_trunc('day', now(), 'Asia/Kuala_Lumpur');
  select count(*) into v_open from public.ai_calls c
    where c.finished_at is null and c.started_at > now() - interval '5 minutes';
  if v_spent + p_reserve > p_daily then
    return query select null::uuid, 'budget';
  elsif v_open >= p_concurrent then
    return query select null::uuid, 'busy';
  else
    insert into public.ai_calls (run_id, purpose, model, reserved_usd)
      values (p_run, p_purpose, p_model, p_reserve) returning ai_calls.id into v_id;
    return query select v_id, null::text;
  end if;
end $$;

-- Stores a finished draft. Returns false if the run already has one.
create function public.save_draft(
  p_run uuid, p_model text, p_output jsonb, p_concerns text[]
) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_project uuid;
begin
  update public.ai_generation_runs
    set status = 'drafted', error = null, finished_at = now()
    where id = p_run and status <> 'drafted' returning project_id into v_project;
  if v_project is null then
    return false;
  end if;
  update public.ai_update_drafts set status = 'superseded'
    where project_id = v_project and status = 'pending';
  insert into public.ai_update_drafts (run_id, project_id, model, output, concerns)
    values (p_run, v_project, p_model, p_output, p_concerns);
  return true;
end $$;

-- Asks for the drafts that are due. Evenings in Malaysia, when the AI costs half as much.
create function public.queue_due_drafts(p_now timestamptz default now()) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_local timestamp := p_now at time zone 'Asia/Kuala_Lumpur';
  v_evening boolean := v_local::time >= '18:30';
  v_count integer := 0;
  v_row record;
begin
  for v_row in
    select s.project_id, s.frequency, (
      select count(*) from public.github_activity a
      join public.github_events e on e.id = a.event_id
      where a.project_id = s.project_id and e.processed_at > coalesce((
        select max(r.created_at) from public.ai_generation_runs r
        where r.project_id = s.project_id), p_now - interval '30 days')) as fresh,
      (select max(r.created_at) from public.ai_generation_runs r
        where r.project_id = s.project_id and r.requested_by is null) as last_auto
    from public.project_ai_settings s
    join public.projects p on p.id = s.project_id
    where s.frequency <> 'manual' and private.ai_allowed(s.project_id)
      and p.status in ('in_progress', 'awaiting_client', 'under_review', 'maintenance')
  loop
    -- Nothing new means nothing to say. At most one automatic draft a day.
    if v_row.fresh = 0
      or (v_row.last_auto at time zone 'Asia/Kuala_Lumpur')::date = v_local::date then
      continue;
    end if;
    if (v_row.frequency = 'activity' and v_row.fresh >= 10)
      or (v_row.frequency = 'daily' and v_evening)
      or (v_row.frequency = 'weekly' and v_evening and extract(isodow from v_local) = 5) then
      if private.queue_run(v_row.project_id, null, null) is not null then
        v_count := v_count + 1;
      end if;
    end if;
  end loop;
  return v_count;
end $$;

grant execute on function public.ai_allowed(uuid),
  public.start_ai_call(uuid, text, text, numeric, numeric, integer),
  public.save_draft(uuid, text, jsonb, text[]), public.queue_due_drafts(timestamptz)
  to service_role;
