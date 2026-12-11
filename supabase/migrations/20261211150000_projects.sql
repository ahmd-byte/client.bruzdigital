-- Projects, milestones, tasks and templates. Design: ARCHITECTURE.md sections 5-6.

-- Tables -------------------------------------------------------------------------------------
create table public.project_types (
  name text primary key check (length(btrim(name)) between 1 and 80)
);
insert into public.project_types (name) values
  ('Website development'), ('E-commerce development'), ('Business automation'),
  ('AI solutions'), ('Custom software'), ('Consultation'), ('Other');

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.client_organisations (id),
  name text not null check (length(btrim(name)) between 1 and 160),
  -- Clients read this table, so nothing internal may be added to it.
  description text check (length(description) <= 2000),
  type text not null references public.project_types (name) on update cascade,
  status text not null default 'planning' check (status in ('planning', 'in_progress',
    'awaiting_client', 'under_review', 'on_hold', 'completed', 'maintenance')),
  start_date date,
  target_date date,
  archived_at timestamptz,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, organisation_id),
  check (target_date >= start_date)
);
create index on public.projects (organisation_id);
create index on public.projects (type);
create index on public.projects (created_by);

create table public.project_members (
  project_id uuid not null references public.projects (id),
  user_id uuid not null references public.staff_members (user_id),
  role text not null check (role in ('lead', 'member')),
  created_at timestamptz not null default now(),
  primary key (project_id, user_id)
);
create unique index project_members_one_lead on public.project_members (project_id)
  where role = 'lead';
create index on public.project_members (user_id);

create table public.milestones (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null,
  organisation_id uuid not null,
  position integer not null,
  name text not null check (length(btrim(name)) between 1 and 120),
  -- Clients read visible milestones in full, so nothing internal may be added here either.
  description text check (length(description) <= 1000),
  weight integer not null check (weight between 0 and 100),
  completion integer not null default 0 check (completion between 0 and 100),
  status text not null default 'not_started'
    check (status in ('not_started', 'in_progress', 'completed')),
  start_date date,
  target_date date,
  client_visible boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, project_id),
  -- A milestone cannot belong to one client while its project belongs to another.
  foreign key (project_id, organisation_id) references public.projects (id, organisation_id),
  check (target_date >= start_date),
  -- Status and percentage can never disagree.
  check ((status = 'completed') = (completion = 100)),
  check (status <> 'not_started' or completion = 0)
);
create index on public.milestones (project_id, organisation_id);

create table public.milestone_members (
  milestone_id uuid not null,
  project_id uuid not null,
  user_id uuid not null,
  primary key (milestone_id, user_id),
  foreign key (milestone_id, project_id) references public.milestones (id, project_id)
    on delete cascade,
  foreign key (project_id, user_id) references public.project_members (project_id, user_id)
    on delete cascade
);
create index on public.milestone_members (project_id, user_id);

-- Staff only.
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id),
  milestone_id uuid not null,
  title text not null check (length(btrim(title)) between 1 and 200),
  description text check (length(description) <= 5000),
  notes text check (length(notes) <= 5000),
  status text not null default 'to_do'
    check (status in ('to_do', 'in_progress', 'blocked', 'in_review', 'completed')),
  priority text not null default 'normal' check (priority in ('low', 'normal', 'high', 'urgent')),
  assignee_id uuid,
  due_date date,
  completed_at timestamptz,
  github_url text check (github_url ~ '^https://github\.com/' and length(github_url) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (milestone_id, project_id) references public.milestones (id, project_id),
  -- Only someone on the project can be given a task; leaving the project returns it.
  foreign key (project_id, assignee_id) references public.project_members (project_id, user_id)
    on delete set null (assignee_id)
);
create index on public.tasks (project_id, assignee_id);
create index on public.tasks (milestone_id, project_id);
create index on public.tasks (assignee_id);

create table public.project_templates (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(btrim(name)) between 1 and 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.project_template_milestones (
  template_id uuid not null references public.project_templates (id) on delete cascade,
  position integer not null,
  name text not null check (length(btrim(name)) between 1 and 120),
  weight integer not null check (weight between 0 and 100),
  primary key (template_id, position)
);

with t as (
  insert into public.project_templates (name) values ('Website'), ('AI automation')
  returning id, name
)
insert into public.project_template_milestones (template_id, position, name, weight)
select t.id, m.position, m.name, m.weight
from t join (values
  ('Website', 1, 'Requirements', 10), ('Website', 2, 'UI/UX design', 20),
  ('Website', 3, 'Development', 35), ('Website', 4, 'Testing', 15),
  ('Website', 5, 'Client review', 10), ('Website', 6, 'Deployment', 10),
  ('AI automation', 1, 'Business discovery', 10), ('AI automation', 2, 'Process analysis', 10),
  ('AI automation', 3, 'Solution design', 15), ('AI automation', 4, 'AI development', 30),
  ('AI automation', 5, 'Integration', 15), ('AI automation', 6, 'Testing', 10),
  ('AI automation', 7, 'Delivery', 10)
) as m (template, position, name, weight) on m.template = t.name;

-- Access helpers -----------------------------------------------------------------------------
-- 'super_admin', 'lead', 'member', or null for everyone else, clients included.
create function private.project_role(p_project uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when private.is_super_admin() then 'super_admin'
    when private.is_staff() then (
      select m.role from public.project_members m
      where m.project_id = p_project and m.user_id = auth.uid())
  end;
$$;

-- Archived projects, and those of archived clients, are read-only.
create function private.project_open(p_project uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.projects p
    join public.client_organisations o on o.id = p.organisation_id
    where p.id = p_project and p.archived_at is null and o.status <> 'archived');
$$;

create function private.can_edit_project(p_project uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.project_role(p_project) in ('super_admin', 'lead'), false)
    and private.project_open(p_project);
$$;

create function private.can_see_project(p_project uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.project_role(p_project) is not null or exists (
    select 1 from public.projects p
    where p.id = p_project and p.archived_at is null
      and p.organisation_id = private.my_organisation_id());
$$;

-- Staff on any of a client's projects may read that client's business profile.
create function private.works_for(p_organisation uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_staff() and exists (
    select 1 from public.projects p
    join public.project_members m on m.project_id = p.id
    where p.organisation_id = p_organisation and m.user_id = auth.uid());
$$;

grant execute on function private.project_role(uuid), private.project_open(uuid),
  private.can_edit_project(uuid), private.can_see_project(uuid), private.works_for(uuid)
  to authenticated;

-- Row security -------------------------------------------------------------------------------
alter table public.project_types enable row level security;
alter table public.projects enable row level security;
alter table public.project_members enable row level security;
alter table public.milestones enable row level security;
alter table public.milestone_members enable row level security;
alter table public.tasks enable row level security;
alter table public.project_templates enable row level security;
alter table public.project_template_milestones enable row level security;

alter policy "read own organisation, or all as super admin" on public.client_organisations
  using (
    id = (select private.my_organisation_id())
    or (select private.is_super_admin())
    or private.works_for(id)
  );

grant select, insert, delete on public.project_types to authenticated;
create policy "staff read" on public.project_types
  for select to authenticated using ((select private.is_staff()));
create policy "super admin adds" on public.project_types
  for insert to authenticated with check ((select private.is_super_admin()));
create policy "super admin removes" on public.project_types
  for delete to authenticated using ((select private.is_super_admin()));

-- Computed fields take the whole row, so every column must be readable.
grant select on public.projects to authenticated;
grant update (name, description, type, status, start_date, target_date)
  on public.projects to authenticated;
create policy "read own or assigned" on public.projects
  for select to authenticated
  using (
    (organisation_id = (select private.my_organisation_id()) and archived_at is null)
    or private.project_role(id) is not null
  );
create policy "leads edit" on public.projects
  for update to authenticated
  using (private.can_edit_project(id)) with check (private.can_edit_project(id));

grant select on public.project_members to authenticated;
create policy "staff on the project read" on public.project_members
  for select to authenticated using (private.project_role(project_id) is not null);

grant select on public.milestones to authenticated;
grant update (status, completion) on public.milestones to authenticated;
create policy "staff read, clients read visible" on public.milestones
  for select to authenticated
  using (
    private.project_role(project_id) is not null
    or (client_visible and organisation_id = (select private.my_organisation_id())
      and private.can_see_project(project_id))
  );
create policy "leads record progress" on public.milestones
  for update to authenticated
  using (private.can_edit_project(project_id))
  with check (private.can_edit_project(project_id));

grant select, insert, delete on public.milestone_members to authenticated;
create policy "staff on the project read" on public.milestone_members
  for select to authenticated using (private.project_role(project_id) is not null);
create policy "leads assign" on public.milestone_members
  for insert to authenticated with check (private.can_edit_project(project_id));
create policy "leads unassign" on public.milestone_members
  for delete to authenticated using (private.can_edit_project(project_id));

grant select, delete on public.tasks to authenticated;
grant insert (project_id, milestone_id, title, description, notes, status, priority,
  assignee_id, due_date, github_url) on public.tasks to authenticated;
grant update (milestone_id, title, description, notes, status, priority,
  assignee_id, due_date, github_url) on public.tasks to authenticated;
create policy "staff on the project read" on public.tasks
  for select to authenticated using (private.project_role(project_id) is not null);
create policy "leads add any, members add their own" on public.tasks
  for insert to authenticated
  with check (
    private.can_edit_project(project_id)
    or (assignee_id = (select auth.uid()) and private.project_role(project_id) = 'member'
      and private.project_open(project_id))
  );
create policy "leads edit any, members edit their own" on public.tasks
  for update to authenticated
  using (
    private.can_edit_project(project_id)
    or (assignee_id = (select auth.uid()) and private.project_role(project_id) = 'member'
      and private.project_open(project_id))
  )
  with check (
    private.can_edit_project(project_id)
    or (assignee_id = (select auth.uid()) and private.project_role(project_id) = 'member'
      and private.project_open(project_id))
  );
create policy "leads delete" on public.tasks
  for delete to authenticated using (private.can_edit_project(project_id));

grant select, delete on public.project_templates to authenticated;
create policy "staff read" on public.project_templates
  for select to authenticated using ((select private.is_staff()));
create policy "super admin deletes" on public.project_templates
  for delete to authenticated using ((select private.is_super_admin()));
grant select on public.project_template_milestones to authenticated;
create policy "staff read" on public.project_template_milestones
  for select to authenticated using ((select private.is_staff()));

-- Triggers -----------------------------------------------------------------------------------
create trigger touch before update on public.projects
  for each row execute function private.touch_updated_at();
create trigger touch before update on public.milestones
  for each row execute function private.touch_updated_at();
create trigger touch before update on public.tasks
  for each row execute function private.touch_updated_at();
create trigger touch before update on public.project_templates
  for each row execute function private.touch_updated_at();

create function private.check_project_status() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_total integer;
begin
  if not (old.status || '>' || new.status) = any (array[
    'planning>in_progress', 'planning>on_hold',
    'in_progress>awaiting_client', 'in_progress>under_review', 'in_progress>on_hold',
    'in_progress>completed',
    'awaiting_client>in_progress', 'awaiting_client>under_review', 'awaiting_client>on_hold',
    'under_review>in_progress', 'under_review>awaiting_client', 'under_review>on_hold',
    'under_review>completed',
    'on_hold>planning', 'on_hold>in_progress',
    'completed>maintenance', 'completed>in_progress',
    'maintenance>in_progress', 'maintenance>completed'
  ]) then
    raise exception 'A project cannot go straight to that status' using errcode = 'P0001';
  end if;
  if old.status = 'completed' and new.status = 'in_progress'
    and auth.uid() is not null and not private.is_super_admin() then
    raise exception 'Only a super admin can reopen a completed project' using errcode = 'P0001';
  end if;
  if new.status not in ('planning', 'on_hold') then
    select coalesce(sum(weight), 0) into v_total
      from public.milestones where project_id = new.id;
    if v_total <> 100 then
      raise exception 'Milestone weights must total 100%% first. They total %', v_total || '%'
        using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;
create trigger check_status before update of status on public.projects
  for each row when (old.status is distinct from new.status)
  execute function private.check_project_status();

create function private.set_task_completed_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status <> 'completed' then
    new.completed_at := null;
  elsif tg_op = 'INSERT' or old.status <> 'completed' then
    new.completed_at := now();
  end if;
  return new;
end $$;
create trigger set_completed_at before insert or update of status on public.tasks
  for each row execute function private.set_task_completed_at();

-- As before, but also records which project a change belongs to.
create or replace function private.audit() returns trigger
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
  if v_row ? 'project_id' then
    v_changes := v_changes || jsonb_build_object(
      'project', jsonb_build_object('to', v_row -> 'project_id'));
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

create trigger audit after insert or update or delete on public.projects
  for each row execute function private.audit('status', 'archived_at');
create trigger audit after insert or update or delete on public.project_members
  for each row execute function private.audit('role');
create trigger audit after insert or update or delete on public.milestones
  for each row execute function private.audit(
    'name', 'weight', 'completion', 'status', 'client_visible');

-- Computed fields on projects ----------------------------------------------------------------
-- These can also be called directly with any ID, so each one checks access itself.

-- Null while there are no milestones. Rounded down, so 100 always means finished.
create function public.progress(p public.projects) returns integer
language sql stable security definer set search_path = '' as $$
  select case when count(*) > 0 then floor(sum(m.weight * m.completion) / 100.0)::integer end
  from public.milestones m
  where m.project_id = p.id and private.can_see_project(p.id);
$$;

create function public.my_role(p public.projects) returns text
language sql stable set search_path = '' as $$ select private.project_role(p.id) $$;

create function public.editable(p public.projects) returns boolean
language sql stable set search_path = '' as $$ select private.can_edit_project(p.id) $$;

grant execute on function public.progress(public.projects), public.my_role(public.projects),
  public.editable(public.projects) to authenticated;

-- API functions ------------------------------------------------------------------------------
-- Names and job titles only. Clients are not given IDs or told who is suspended.
create function public.project_team(p_project uuid)
returns table (user_id uuid, full_name text, job_title text, role text)
language sql stable security definer set search_path = '' as $$
  select case when private.project_role(p_project) is not null then m.user_id end,
    f.full_name, s.job_title, m.role
  from public.project_members m
  join public.staff_members s on s.user_id = m.user_id
  join public.profiles f on f.id = m.user_id
  where m.project_id = p_project and private.can_see_project(p_project)
    and (s.status = 'active' or private.project_role(p_project) is not null)
  order by m.role, f.full_name;
$$;

create function public.assignable_staff(p_project uuid)
returns table (user_id uuid, full_name text, job_title text)
language sql stable security definer set search_path = '' as $$
  select s.user_id, f.full_name, s.job_title
  from public.staff_members s join public.profiles f on f.id = s.user_id
  where private.can_edit_project(p_project) and s.status = 'active'
    and not exists (select 1 from public.project_members m
      where m.project_id = p_project and m.user_id = s.user_id)
  order by f.full_name;
$$;

create function public.create_project(
  p_organisation uuid, p_name text, p_type text, p_lead uuid,
  p_template uuid default null, p_description text default null,
  p_start date default null, p_target date default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if not private.is_super_admin() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if not exists (select 1 from public.client_organisations
    where id = p_organisation and status <> 'archived') then
    raise exception 'That client is archived' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.staff_members
    where user_id = p_lead and status = 'active') then
    raise exception 'That person cannot lead a project' using errcode = 'P0001';
  end if;
  insert into public.projects (organisation_id, name, type, description, start_date,
    target_date, created_by)
  values (p_organisation, btrim(p_name), p_type, p_description, p_start, p_target, auth.uid())
  returning id into v_id;
  insert into public.project_members (project_id, user_id, role) values (v_id, p_lead, 'lead');
  -- Copied, so later changes to the template leave this project alone.
  insert into public.milestones (project_id, organisation_id, position, name, weight)
    select v_id, p_organisation, t.position, t.name, t.weight
    from public.project_template_milestones t where t.template_id = p_template;
  return v_id;
end $$;

create function public.set_project_archived(p_project uuid, p_archived boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_super_admin() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  update public.projects set archived_at = case when p_archived then now() end
    where id = p_project and (archived_at is null) = p_archived;
  return found;
end $$;

-- p_role null removes the person. Leads choose members; only a super admin changes the lead.
create function public.set_project_member(p_project uuid, p_user uuid, p_role text)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_current text;
begin
  if not private.can_edit_project(p_project) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  perform 1 from public.projects where id = p_project for update;
  select role into v_current from public.project_members
    where project_id = p_project and user_id = p_user;

  if not private.is_super_admin() and (p_role = 'lead' or v_current = 'lead') then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if v_current = 'lead' and p_role is distinct from 'lead' then
    raise exception 'Choose a new lead first' using errcode = 'P0001';
  end if;
  if p_role is null then
    delete from public.project_members where project_id = p_project and user_id = p_user;
    return;
  end if;
  if not exists (select 1 from public.staff_members
    where user_id = p_user and status = 'active') then
    raise exception 'That person cannot be added' using errcode = 'P0001';
  end if;
  if p_role = 'lead' then
    update public.project_members set role = 'member'
      where project_id = p_project and role = 'lead' and user_id <> p_user;
  end if;
  insert into public.project_members (project_id, user_id, role)
    values (p_project, p_user, p_role)
    on conflict (project_id, user_id) do update set role = excluded.role;
end $$;

-- A fingerprint of the plan, so a page left open cannot overwrite someone else's changes.
create function public.plan_version(p_project uuid) returns text
language sql stable security definer set search_path = '' as $$
  select md5(coalesce(string_agg(
    row(m.id, m.name, m.description, m.weight, m.start_date, m.target_date,
      m.client_visible)::text, '|' order by m.position), ''))
  from public.milestones m
  where m.project_id = p_project and private.project_role(p_project) is not null;
$$;

-- Saves the whole plan at once, so the weights are checked together.
create function public.save_milestones(p_project uuid, p_version text, p_milestones jsonb)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_project public.projects;
  v_total integer;
  v_row record;
begin
  if not private.can_edit_project(p_project) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  select * into v_project from public.projects where id = p_project for update;
  if public.plan_version(p_project) <> p_version then
    raise exception 'Someone else changed these milestones. Reload the page and try again'
      using errcode = 'P0001';
  end if;

  select coalesce(sum((m ->> 'weight')::integer), 0) into v_total
    from jsonb_array_elements(p_milestones) m;
  if v_total > 100 then
    raise exception 'Weights cannot total more than 100%%. They total %', v_total || '%'
      using errcode = 'P0001';
  end if;
  if v_total <> 100 and v_project.status not in ('planning', 'on_hold') then
    raise exception 'Weights must total 100%%. They total %', v_total || '%' using errcode = 'P0001';
  end if;

  begin
    delete from public.milestones where project_id = p_project and id not in (
      select (m ->> 'id')::uuid from jsonb_array_elements(p_milestones) m
      where m ->> 'id' is not null);
  exception when foreign_key_violation then
    raise exception 'A milestone with tasks cannot be removed. Move or delete its tasks first'
      using errcode = 'P0001';
  end;

  for v_row in
    select x.position, (x.m ->> 'id')::uuid as id, btrim(x.m ->> 'name') as name,
      x.m ->> 'description' as description, (x.m ->> 'weight')::integer as weight,
      (x.m ->> 'startDate')::date as start_date, (x.m ->> 'targetDate')::date as target_date,
      (x.m ->> 'clientVisible')::boolean as client_visible
    from jsonb_array_elements(p_milestones) with ordinality as x (m, position)
  loop
    if v_row.id is null then
      insert into public.milestones (project_id, organisation_id, position, name, description,
        weight, start_date, target_date, client_visible)
      values (p_project, v_project.organisation_id, v_row.position, v_row.name,
        v_row.description, v_row.weight, v_row.start_date, v_row.target_date,
        v_row.client_visible);
    else
      update public.milestones set position = v_row.position, name = v_row.name,
        description = v_row.description, weight = v_row.weight, start_date = v_row.start_date,
        target_date = v_row.target_date, client_visible = v_row.client_visible
      where id = v_row.id and project_id = p_project;
      if not found then
        raise exception 'That milestone is not in this project' using errcode = '42501';
      end if;
    end if;
  end loop;
end $$;

create function public.save_template(p_id uuid, p_name text, p_milestones jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := p_id;
  v_total integer;
begin
  if not private.is_super_admin() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  select coalesce(sum((m ->> 'weight')::integer), 0) into v_total
    from jsonb_array_elements(p_milestones) m;
  if v_total <> 100 then
    raise exception 'Weights must total 100%%. They total %', v_total || '%' using errcode = 'P0001';
  end if;
  begin
    if v_id is null then
      insert into public.project_templates (name) values (btrim(p_name)) returning id into v_id;
    else
      update public.project_templates set name = btrim(p_name) where id = v_id;
      if not found then
        raise exception 'That template no longer exists' using errcode = 'P0001';
      end if;
    end if;
  exception when unique_violation then
    raise exception 'Another template already has that name' using errcode = 'P0001';
  end;
  delete from public.project_template_milestones where template_id = v_id;
  insert into public.project_template_milestones (template_id, position, name, weight)
    select v_id, x.position, btrim(x.m ->> 'name'), (x.m ->> 'weight')::integer
    from jsonb_array_elements(p_milestones) with ordinality as x (m, position);
  return v_id;
end $$;

grant execute on function
  public.project_team(uuid), public.assignable_staff(uuid),
  public.create_project(uuid, text, text, uuid, uuid, text, date, date),
  public.set_project_archived(uuid, boolean), public.set_project_member(uuid, uuid, text),
  public.plan_version(uuid), public.save_milestones(uuid, text, jsonb),
  public.save_template(uuid, text, jsonb)
  to authenticated;
