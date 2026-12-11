-- Deliverables that clients approve, and the edit history of AI drafts.
-- Design: ARCHITECTURE.md sections 5-6.

-- Deliverables -------------------------------------------------------------------------------
create table public.deliverables (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null,
  organisation_id uuid not null,
  milestone_id uuid,
  title text not null check (length(btrim(title)) between 1 and 160),
  created_by uuid default auth.uid() references public.profiles (id),
  created_at timestamptz not null default now(),
  unique (id, project_id, organisation_id),
  foreign key (project_id, organisation_id) references public.projects (id, organisation_id),
  foreign key (milestone_id, project_id) references public.milestones (id, project_id)
    on delete set null (milestone_id)
);
create index on public.deliverables (project_id, organisation_id);
create index on public.deliverables (organisation_id);
create index on public.deliverables (milestone_id, project_id);
create index on public.deliverables (created_by);

-- Each version is reviewed once. Changing something means sending a new version.
create table public.deliverable_versions (
  id uuid primary key default gen_random_uuid(),
  deliverable_id uuid not null,
  project_id uuid not null,
  organisation_id uuid not null,
  number integer not null check (number > 0),
  description text not null check (length(btrim(description)) between 1 and 3000),
  instructions text check (length(instructions) <= 2000),
  preview_url text check (preview_url ~ '^https://' and length(preview_url) <= 500),
  due_date date,
  status text not null default 'draft' check (status in
    ('draft', 'submitted', 'approved', 'changes_requested', 'superseded')),
  created_by uuid default auth.uid() references public.profiles (id),
  created_at timestamptz not null default now(),
  submitted_by uuid references public.profiles (id),
  submitted_at timestamptz,
  unique (deliverable_id, number),
  unique (id, project_id, organisation_id),
  check ((status = 'draft') = (submitted_at is null)),
  foreign key (deliverable_id, project_id, organisation_id)
    references public.deliverables (id, project_id, organisation_id)
);
create index on public.deliverable_versions (deliverable_id, project_id, organisation_id);
create index on public.deliverable_versions (project_id);
create index on public.deliverable_versions (organisation_id, status);
create index on public.deliverable_versions (created_by);
create index on public.deliverable_versions (submitted_by);
create unique index versions_one_draft on public.deliverable_versions (deliverable_id)
  where status = 'draft';
create unique index versions_one_submitted on public.deliverable_versions (deliverable_id)
  where status = 'submitted';

create table public.approval_decisions (
  version_id uuid primary key,
  project_id uuid not null,
  organisation_id uuid not null,
  reviewer_id uuid not null references public.profiles (id),
  -- The name at the time, so history does not change and nobody needs to read profiles.
  reviewer_name text not null,
  decision text not null check (decision in ('approved', 'changes_requested')),
  feedback text check (length(feedback) <= 3000),
  decided_at timestamptz not null default now(),
  check (decision = 'approved' or length(btrim(coalesce(feedback, ''))) > 0),
  foreign key (version_id, project_id, organisation_id)
    references public.deliverable_versions (id, project_id, organisation_id)
);
create index on public.approval_decisions (version_id, project_id, organisation_id);
create index on public.approval_decisions (reviewer_id);

create table public.attachments (
  id uuid primary key default gen_random_uuid(),
  version_id uuid not null,
  project_id uuid not null,
  organisation_id uuid not null,
  name text not null check (length(name) between 1 and 160),
  type text not null check (type in ('image/png', 'image/jpeg', 'image/webp', 'application/pdf')),
  size integer not null check (size between 1 and 4194304),
  -- Where the file is kept. Storage allows only files that have a row here.
  path text not null unique generated always as (version_id::text || '/' || id::text) stored,
  created_at timestamptz not null default now(),
  foreign key (version_id, project_id, organisation_id)
    references public.deliverable_versions (id, project_id, organisation_id) on delete cascade
);
create index on public.attachments (version_id, project_id, organisation_id);

-- Helpers ------------------------------------------------------------------------------------
-- Anyone on an open project may prepare work for the client.
create function private.can_work_on(p_project uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.project_role(p_project) is not null and private.project_open(p_project);
$$;

-- A client sees a deliverable once a version of it has been sent.
create function private.deliverable_sent(p_deliverable uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.deliverable_versions v
    where v.deliverable_id = p_deliverable and v.status <> 'draft');
$$;

create function private.can_see_version(p_version uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.deliverable_versions v
    where v.id = p_version and (private.project_role(v.project_id) is not null
      or (v.status <> 'draft' and v.organisation_id = private.my_organisation_id()
        and private.can_see_project(v.project_id))));
$$;

create function private.can_prepare_version(p_version uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.deliverable_versions v
    where v.id = p_version and v.status = 'draft' and private.can_work_on(v.project_id));
$$;

create function private.file_count(p_version uuid) returns bigint
language sql stable security definer set search_path = '' as $$
  select count(*) from public.attachments a where a.version_id = p_version;
$$;

create function private.can_see_file(p_path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.attachments a
    where a.path = p_path and private.can_see_version(a.version_id));
$$;

create function private.can_change_file(p_path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.attachments a
    where a.path = p_path and private.can_prepare_version(a.version_id));
$$;

grant execute on function private.deliverable_sent(uuid), private.can_see_version(uuid),
  private.can_prepare_version(uuid), private.file_count(uuid), private.can_see_file(text),
  private.can_change_file(text) to authenticated;

-- Row security -------------------------------------------------------------------------------
alter table public.deliverables enable row level security;
alter table public.deliverable_versions enable row level security;
alter table public.approval_decisions enable row level security;
alter table public.attachments enable row level security;

-- Everything is changed through the functions below. Clients read these tables, so the columns
-- that say who did something are left out.
grant select (id, project_id, organisation_id, milestone_id, title, created_at)
  on public.deliverables to authenticated;
create policy "staff read, clients read what was sent" on public.deliverables
  for select to authenticated
  using (
    private.project_role(project_id) is not null
    or (organisation_id = (select private.my_organisation_id())
      and private.can_see_project(project_id) and private.deliverable_sent(id))
  );

grant select (id, deliverable_id, project_id, organisation_id, number, description,
  instructions, preview_url, due_date, status, created_at, submitted_at)
  on public.deliverable_versions to authenticated;
create policy "staff read, clients read what was sent" on public.deliverable_versions
  for select to authenticated
  using (
    private.project_role(project_id) is not null
    or (status <> 'draft' and organisation_id = (select private.my_organisation_id())
      and private.can_see_project(project_id))
  );

grant select (version_id, project_id, organisation_id, reviewer_name, decision, feedback,
  decided_at) on public.approval_decisions to authenticated;
create policy "staff and the client read" on public.approval_decisions
  for select to authenticated
  using (
    private.project_role(project_id) is not null
    or (organisation_id = (select private.my_organisation_id())
      and private.can_see_project(project_id))
  );

grant select, delete on public.attachments to authenticated;
grant insert (id, version_id, project_id, organisation_id, name, type, size)
  on public.attachments to authenticated;
create policy "staff read, clients read what was sent" on public.attachments
  for select to authenticated using (private.can_see_version(version_id));
create policy "staff add before sending" on public.attachments
  for insert to authenticated
  with check (private.can_prepare_version(version_id) and private.file_count(version_id) < 5);
create policy "staff remove before sending" on public.attachments
  for delete to authenticated using (private.can_prepare_version(version_id));

-- Files --------------------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('deliverables', 'deliverables', false, 4194304,
  array['image/png', 'image/jpeg', 'image/webp', 'application/pdf']);

create policy "deliverable files: read" on storage.objects
  for select to authenticated
  using (bucket_id = 'deliverables' and private.can_see_file(name));
create policy "deliverable files: add" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'deliverables' and private.can_change_file(name));
create policy "deliverable files: remove" on storage.objects
  for delete to authenticated
  using (bucket_id = 'deliverables' and private.can_change_file(name));

-- Triggers -----------------------------------------------------------------------------------
create trigger audit after insert or update or delete on public.deliverable_versions
  for each row execute function private.audit('status');

create function private.refuse_decision_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'A decision cannot be changed' using errcode = '42501';
end $$;
create trigger append_only before update or delete or truncate on public.approval_decisions
  for each statement execute function private.refuse_decision_change();

-- API functions for staff --------------------------------------------------------------------
-- The form supplies the ID, so sending it twice cannot create two.
create function public.create_deliverable(
  p_id uuid, p_project uuid, p_title text, p_milestone uuid, p_description text,
  p_instructions text, p_preview_url text, p_due_date date
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.can_work_on(p_project) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  insert into public.deliverables (id, project_id, organisation_id, milestone_id, title)
    select p_id, p.id, p.organisation_id, p_milestone, btrim(p_title)
    from public.projects p where p.id = p_project;
  insert into public.deliverable_versions (deliverable_id, project_id, organisation_id, number,
      description, instructions, preview_url, due_date)
    select d.id, d.project_id, d.organisation_id, 1, p_description, p_instructions,
      p_preview_url, p_due_date
    from public.deliverables d where d.id = p_id;
end $$;

create function public.start_version(
  p_deliverable uuid, p_description text, p_instructions text, p_preview_url text,
  p_due_date date
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_deliverable public.deliverables;
begin
  select * into v_deliverable from public.deliverables where id = p_deliverable for update;
  if v_deliverable.id is null or not private.can_work_on(v_deliverable.project_id) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if exists (select 1 from public.deliverable_versions v
      where v.deliverable_id = p_deliverable and v.status = 'draft') then
    raise exception 'A new version is already being prepared. Reload the page'
      using errcode = 'P0001';
  end if;
  insert into public.deliverable_versions (deliverable_id, project_id, organisation_id, number,
      description, instructions, preview_url, due_date)
    select p_deliverable, v_deliverable.project_id, v_deliverable.organisation_id,
      max(v.number) + 1, p_description, p_instructions, p_preview_url, p_due_date
    from public.deliverable_versions v where v.deliverable_id = p_deliverable;
end $$;

-- Locks a version's deliverable, so sending, answering and editing happen one at a time.
create function private.lock_version(p_version uuid) returns public.deliverable_versions
language plpgsql security definer set search_path = '' as $$
declare
  v_version public.deliverable_versions;
begin
  perform 1 from public.deliverables d
    where d.id = (select v.deliverable_id from public.deliverable_versions v
      where v.id = p_version) for update;
  select * into v_version from public.deliverable_versions where id = p_version;
  return v_version;
end $$;

-- The title and milestone can change only until the first version is sent.
create function public.save_version(
  p_version uuid, p_title text, p_milestone uuid, p_description text, p_instructions text,
  p_preview_url text, p_due_date date
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_version public.deliverable_versions := private.lock_version(p_version);
begin
  if v_version.id is null or not private.can_work_on(v_version.project_id) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if v_version.status <> 'draft' then
    raise exception 'This version has been sent, so it can no longer be changed'
      using errcode = 'P0001';
  end if;
  update public.deliverable_versions
    set description = p_description, instructions = p_instructions,
      preview_url = p_preview_url, due_date = p_due_date
    where id = p_version;
  if v_version.number = 1 then
    update public.deliverables set title = btrim(p_title), milestone_id = p_milestone
      where id = v_version.deliverable_id;
  end if;
end $$;

-- Its files must be removed first, through Storage.
create function public.discard_version(p_version uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_version public.deliverable_versions := private.lock_version(p_version);
begin
  if v_version.id is null or not private.can_work_on(v_version.project_id) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if v_version.status <> 'draft' then
    raise exception 'This version has been sent, so it can no longer be changed'
      using errcode = 'P0001';
  end if;
  delete from public.deliverable_versions where id = p_version;
  if v_version.number = 1 then
    delete from public.deliverables where id = v_version.deliverable_id;
  end if;
end $$;

create function public.submit_version(p_version uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_version public.deliverable_versions := private.lock_version(p_version);
begin
  if v_version.id is null or not private.can_edit_project(v_version.project_id) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if v_version.status <> 'draft' then
    raise exception 'This version has already been sent' using errcode = 'P0001';
  end if;
  -- A request nobody can answer would only wait.
  if not exists (
    select 1 from public.client_memberships m
    join public.client_organisations o on o.id = m.organisation_id
    where m.organisation_id = v_version.organisation_id and m.status = 'active'
      and m.can_approve and o.status = 'active') then
    raise exception 'Nobody at this client can approve work yet. A super admin can allow it on the client''s page'
      using errcode = 'P0001';
  end if;
  update public.deliverable_versions set status = 'superseded'
    where deliverable_id = v_version.deliverable_id and status = 'submitted';
  update public.deliverable_versions
    set status = 'submitted', submitted_by = auth.uid(), submitted_at = now()
    where id = p_version;
end $$;

-- For clients --------------------------------------------------------------------------------
-- Only someone the client trusts to approve. Never staff on a client's behalf.
create function public.decide_version(p_version uuid, p_decision text, p_feedback text)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_version public.deliverable_versions := private.lock_version(p_version);
begin
  if v_version.id is null
    or v_version.organisation_id is distinct from private.my_organisation_id()
    or not private.can_see_project(v_version.project_id)
    or not exists (select 1 from public.client_memberships m
      where m.user_id = auth.uid() and m.organisation_id = v_version.organisation_id
        and m.status = 'active' and m.can_approve) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if v_version.status <> 'submitted' then
    raise exception 'This has already been answered or replaced. Reload the page'
      using errcode = 'P0001';
  end if;
  insert into public.approval_decisions (version_id, project_id, organisation_id, reviewer_id,
      reviewer_name, decision, feedback)
    select p_version, v_version.project_id, v_version.organisation_id, f.id, f.full_name,
      p_decision, nullif(btrim(p_feedback), '')
    from public.profiles f where f.id = auth.uid();
  update public.deliverable_versions set status = p_decision where id = p_version;
end $$;

-- Edit history of AI drafts ------------------------------------------------------------------
-- The AI's own words stay in ai_update_drafts. Each time a person saves, theirs are added here.
create table public.ai_draft_revisions (
  id bigint generated always as identity primary key,
  draft_id uuid not null,
  project_id uuid not null,
  editor_id uuid not null references public.profiles (id),
  editor_name text not null,
  title text not null check (length(btrim(title)) between 1 and 160),
  summary text not null check (length(btrim(summary)) between 1 and 3000),
  done text check (length(done) <= 2000),
  doing text check (length(doing) <= 2000),
  planned text check (length(planned) <= 2000),
  milestone_id uuid,
  created_at timestamptz not null default now(),
  foreign key (draft_id, project_id) references public.ai_update_drafts (id, project_id)
);
create index on public.ai_draft_revisions (draft_id, project_id);
create index on public.ai_draft_revisions (project_id);
create index on public.ai_draft_revisions (editor_id);
alter table public.ai_draft_revisions enable row level security;
grant select on public.ai_draft_revisions to authenticated;
create policy "staff on the project read" on public.ai_draft_revisions
  for select to authenticated using (private.project_role(project_id) is not null);

-- Locks the draft, checks it may still be edited, and keeps the words.
create function private.revise_draft(
  p_draft uuid, p_title text, p_summary text, p_milestone uuid,
  p_done text, p_doing text, p_planned text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_draft public.ai_update_drafts;
begin
  select * into v_draft from public.ai_update_drafts where id = p_draft for update;
  if v_draft.id is null or not private.can_edit_project(v_draft.project_id) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if v_draft.status <> 'pending' then
    raise exception 'This draft is no longer waiting for review. Reload the page'
      using errcode = 'P0001';
  end if;
  insert into public.ai_draft_revisions (draft_id, project_id, editor_id, editor_name, title,
      summary, done, doing, planned, milestone_id)
    select p_draft, v_draft.project_id, f.id, f.full_name, p_title, p_summary, p_done, p_doing,
      p_planned, p_milestone
    from public.profiles f where f.id = auth.uid();
  return v_draft.project_id;
end $$;

create function public.save_draft_edits(
  p_draft uuid, p_title text, p_summary text, p_milestone uuid,
  p_done text, p_doing text, p_planned text
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.revise_draft(p_draft, p_title, p_summary, p_milestone, p_done, p_doing,
    p_planned);
end $$;

create or replace function public.publish_draft(
  p_draft uuid, p_title text, p_summary text, p_milestone uuid,
  p_done text, p_doing text, p_planned text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_project uuid := private.revise_draft(p_draft, p_title, p_summary, p_milestone, p_done,
    p_doing, p_planned);
  v_update uuid;
begin
  insert into public.progress_updates (project_id, organisation_id, milestone_id, title, summary,
      done, doing, planned, source_draft_id)
    select p.id, p.organisation_id, p_milestone, p_title, p_summary, p_done, p_doing, p_planned,
      p_draft
    from public.projects p where p.id = v_project
    returning id into v_update;
  update public.ai_update_drafts
    set status = 'published', reviewed_by = auth.uid(), reviewed_at = now()
    where id = p_draft;
  return v_update;
end $$;

grant execute on function
  public.create_deliverable(uuid, uuid, text, uuid, text, text, text, date),
  public.start_version(uuid, text, text, text, date),
  public.save_version(uuid, text, uuid, text, text, text, date),
  public.discard_version(uuid), public.submit_version(uuid),
  public.decide_version(uuid, text, text),
  public.save_draft_edits(uuid, text, text, uuid, text, text, text)
  to authenticated;
