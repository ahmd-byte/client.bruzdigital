-- Progress updates, written by staff and read by clients.

create table public.progress_updates (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null,
  organisation_id uuid not null,
  milestone_id uuid,
  author_id uuid not null default auth.uid() references public.profiles (id),
  title text not null check (length(btrim(title)) between 1 and 160),
  summary text not null check (length(btrim(summary)) between 1 and 3000),
  done text check (length(done) <= 2000),
  doing text check (length(doing) <= 2000),
  planned text check (length(planned) <= 2000),
  published_at timestamptz not null default now(),
  -- Set when an update is taken back. The client no longer sees it, but we keep it.
  withdrawn_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (project_id, organisation_id) references public.projects (id, organisation_id),
  foreign key (milestone_id, project_id) references public.milestones (id, project_id)
    on delete set null (milestone_id)
);
create index on public.progress_updates (organisation_id, published_at desc);
create index on public.progress_updates (project_id, organisation_id);
create index on public.progress_updates (milestone_id, project_id);
create index on public.progress_updates (author_id);

alter table public.progress_updates enable row level security;
grant select on public.progress_updates to authenticated;
-- The form supplies the ID, so pressing Publish twice cannot create two updates.
grant insert (id, project_id, organisation_id, milestone_id, title, summary, done, doing, planned)
  on public.progress_updates to authenticated;
grant update (milestone_id, title, summary, done, doing, planned, withdrawn_at)
  on public.progress_updates to authenticated;

create policy "staff read all, clients read published" on public.progress_updates
  for select to authenticated
  using (
    private.project_role(project_id) is not null
    or (withdrawn_at is null and organisation_id = (select private.my_organisation_id())
      and private.can_see_project(project_id))
  );
create policy "leads publish" on public.progress_updates
  for insert to authenticated with check (private.can_edit_project(project_id));
create policy "leads correct" on public.progress_updates
  for update to authenticated
  using (private.can_edit_project(project_id))
  with check (private.can_edit_project(project_id));

create trigger touch before update on public.progress_updates
  for each row execute function private.touch_updated_at();
-- Clients rely on these words, so every change to them is kept.
create trigger audit after insert or update or delete on public.progress_updates
  for each row execute function private.audit(
    'title', 'summary', 'done', 'doing', 'planned', 'withdrawn_at');

-- Clients cannot read staff profiles. Looks the update up by ID, because the caller could
-- otherwise pass in somebody else's author_id.
create function public.author_name(u public.progress_updates) returns text
language sql stable security definer set search_path = '' as $$
  select f.full_name
  from public.progress_updates x join public.profiles f on f.id = x.author_id
  where x.id = u.id and private.can_see_project(x.project_id)
    and (x.withdrawn_at is null or private.project_role(x.project_id) is not null);
$$;
grant execute on function public.author_name(public.progress_updates) to authenticated;
