-- Notices in the portal, and emails to staff. Design: ARCHITECTURE.md section 10.

-- Tables -------------------------------------------------------------------------------------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id),
  kind text not null check (kind in (
    -- For clients.
    'update_published', 'approval_requested', 'new_version', 'approval_due',
    'milestone_completed', 'milestone_moved', 'project_status',
    -- For staff.
    'client_approved', 'client_changes', 'draft_ready', 'task_assigned', 'project_assigned',
    'milestone_overdue', 'system_failure')),
  -- Null only for something that belongs to no project.
  project_id uuid references public.projects (id),
  -- What it is about: an update, a deliverable, a milestone and so on.
  subject_id uuid,
  title text not null check (length(title) <= 200),
  -- A status, a date or a role, depending on the kind.
  detail text check (length(detail) <= 100),
  -- The same event never tells the same person twice.
  dedupe_key text not null unique,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  check (project_id is not null or kind = 'system_failure')
);
create index on public.notifications (user_id, created_at desc);
create index on public.notifications (user_id) where read_at is null;
create index on public.notifications (project_id);
create index on public.notifications (subject_id);

-- The state of one email to one member of staff. The words are made when it is sent.
create table public.email_deliveries (
  id uuid primary key default gen_random_uuid(),
  notification_id uuid not null unique references public.notifications (id) on delete cascade,
  status text not null default 'queued' check (status in ('queued', 'sent', 'failed', 'skipped')),
  -- A short reason, never anyone's data.
  error text check (length(error) <= 200),
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
create index on public.email_deliveries (status, created_at);

-- No row means every email is wanted.
create table public.notification_preferences (
  user_id uuid primary key references public.profiles (id),
  muted text[] not null default '{}'
    check (muted <@ array['approvals', 'drafts', 'work', 'overdue', 'failures']
      and cardinality(muted) <= 5),
  updated_at timestamptz not null default now()
);

-- Row security -------------------------------------------------------------------------------
alter table public.notifications enable row level security;
alter table public.email_deliveries enable row level security;
alter table public.notification_preferences enable row level security;

grant select (id, user_id, kind, project_id, subject_id, title, detail, read_at, created_at),
  update (read_at) on public.notifications to authenticated;
-- Losing access to a project, or being suspended, hides its notices too.
create policy "read own" on public.notifications
  for select to authenticated
  using (user_id = (select auth.uid()) and case
    when project_id is null then (select private.is_super_admin())
    else private.can_see_project(project_id) end);
create policy "mark own read" on public.notifications
  for update to authenticated
  using (user_id = (select auth.uid()) and case
    when project_id is null then (select private.is_super_admin())
    else private.can_see_project(project_id) end)
  with check (user_id = (select auth.uid()));

grant select on public.email_deliveries to authenticated;
create policy "super admin reads" on public.email_deliveries
  for select to authenticated using ((select private.is_super_admin()));

grant select, insert (user_id, muted), update (user_id, muted)
  on public.notification_preferences to authenticated;
create policy "staff keep their own" on public.notification_preferences
  for all to authenticated
  using (user_id = (select auth.uid()) and (select private.is_staff()))
  with check (user_id = (select auth.uid()) and (select private.is_staff()));

create trigger touch before update on public.notification_preferences
  for each row execute function private.touch_updated_at();

-- Telling people -----------------------------------------------------------------------------
-- The staff preference a kind belongs to. Null for clients, who are never emailed.
create function private.email_group(p_kind text) returns text
language sql immutable set search_path = '' as $$
  select case p_kind
    when 'client_approved' then 'approvals' when 'client_changes' then 'approvals'
    when 'draft_ready' then 'drafts'
    when 'task_assigned' then 'work' when 'project_assigned' then 'work'
    when 'milestone_overdue' then 'overdue' when 'system_failure' then 'failures' end;
$$;

-- Nobody is told about what they did themselves.
create function private.notify(
  p_user uuid, p_kind text, p_project uuid, p_subject uuid, p_title text, p_detail text,
  p_key text, p_email boolean default true
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_key text := p_kind || ':' || p_key || ':' || p_user;
  v_notification uuid;
  v_delivery uuid;
begin
  if p_user is null or p_user is not distinct from auth.uid() then
    return;
  end if;
  insert into public.notifications (user_id, kind, project_id, subject_id, title, detail,
      dedupe_key)
    values (p_user, p_kind, p_project, p_subject, left(p_title, 200), p_detail, v_key)
    on conflict (dedupe_key) do nothing returning id into v_notification;
  if v_notification is null then
    return;
  end if;
  -- The newest news about something replaces what has not been read yet.
  delete from public.notifications
    where user_id = p_user and kind = p_kind and subject_id = p_subject and read_at is null
      and id <> v_notification;

  if p_email and private.email_group(p_kind) is not null and not exists (
    select 1 from public.notification_preferences f
    where f.user_id = p_user and private.email_group(p_kind) = any (f.muted)) then
    insert into public.email_deliveries (notification_id) values (v_notification)
      returning id into v_delivery;
    insert into public.processing_jobs (kind, payload, idempotency_key)
      values ('email.send', jsonb_build_object('delivery', v_delivery),
        'email.send:' || v_delivery);
  end if;
end $$;

-- Everyone at the client who can see the project, or only those who may approve.
create function private.notify_client(
  p_kind text, p_project uuid, p_subject uuid, p_title text, p_detail text, p_key text,
  p_approvers boolean default false
) returns void
language sql security definer set search_path = '' as $$
  select private.notify(m.user_id, p_kind, p_project, p_subject, p_title, p_detail, p_key)
  from public.projects p
  join public.client_organisations o on o.id = p.organisation_id
  join public.client_memberships m on m.organisation_id = o.id
  where p.id = p_project and p.archived_at is null and o.status = 'active'
    and m.status = 'active' and (m.can_approve or not p_approvers);
$$;

create function private.super_admins() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select s.user_id from public.staff_members s
  where s.role = 'super_admin' and s.status = 'active';
$$;

-- The project's lead. If that person is suspended, the super admins, so nothing is missed.
create function private.leads_of(p_project uuid) returns setof uuid
language sql stable security definer set search_path = '' as $$
  with lead as (
    select m.user_id from public.project_members m
    join public.staff_members s on s.user_id = m.user_id
    where m.project_id = p_project and m.role = 'lead' and s.status = 'active')
  select user_id from lead
  union all
  select a from private.super_admins() a where not exists (select 1 from lead);
$$;

-- Once a day for each kind of failure.
create function private.notify_failure(p_what text) returns void
language sql security definer set search_path = '' as $$
  select private.notify(a, 'system_failure', null, null, p_what, null,
    p_what || ':' || (now() at time zone 'Asia/Kuala_Lumpur')::date,
    -- An email about email not working would not arrive.
    p_what <> 'email.send')
  from private.super_admins() a;
$$;

create function private.mark_read(p_kinds text[], p_subject uuid) returns void
language sql security definer set search_path = '' as $$
  update public.notifications set read_at = now()
  where subject_id = p_subject and kind = any (p_kinds) and read_at is null;
$$;

-- Events -------------------------------------------------------------------------------------
create function private.on_update_published() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.withdrawn_at is not null then
    delete from public.notifications where kind = 'update_published' and subject_id = new.id;
  elsif tg_op = 'INSERT' or old.withdrawn_at is not null then
    if new.withdrawn_at is null then
      perform private.notify_client('update_published', new.project_id, new.id, new.title, null,
        new.id::text);
    end if;
  elsif old.title <> new.title then
    update public.notifications set title = new.title
      where kind = 'update_published' and subject_id = new.id;
  end if;
  return null;
end $$;
create trigger notify after insert or update on public.progress_updates
  for each row execute function private.on_update_published();

create function private.on_version_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_item public.deliverables;
begin
  select * into v_item from public.deliverables where id = new.deliverable_id;
  if new.status = 'submitted' then
    perform private.mark_read(array['client_approved', 'client_changes'], v_item.id);
    perform private.notify_client(
      case when new.number = 1 then 'approval_requested' else 'new_version' end,
      new.project_id, v_item.id, v_item.title, null, new.id::text);
    return null;
  end if;

  -- Whatever the client was asked no longer needs an answer.
  perform private.mark_read(array['approval_requested', 'new_version', 'approval_due'],
    v_item.id);
  if new.status in ('approved', 'changes_requested') then
    -- The lead, whoever prepared or sent it, and whoever works on its milestone.
    perform private.notify(w.user_id,
      case new.status when 'approved' then 'client_approved' else 'client_changes' end,
      new.project_id, v_item.id, v_item.title, null, new.id::text)
    from (
      select l as user_id from private.leads_of(new.project_id) l
      union
      select m.user_id from public.project_members m
      join public.staff_members s on s.user_id = m.user_id
      where m.project_id = new.project_id and s.status = 'active'
        and (m.user_id in (v_item.created_by, new.created_by, new.submitted_by)
          or exists (select 1 from public.milestone_members x
            where x.milestone_id = v_item.milestone_id and x.user_id = m.user_id))
    ) w;
  end if;
  return null;
end $$;
create trigger notify after update of status on public.deliverable_versions
  for each row when (old.status is distinct from new.status)
  execute function private.on_version_change();

create function private.on_milestone_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_for_clients constant text[] := array['milestone_completed', 'milestone_moved'];
  v_status text;
begin
  if tg_op = 'DELETE' then
    delete from public.notifications where subject_id = old.id
      and kind in ('milestone_completed', 'milestone_moved', 'milestone_overdue');
    return null;
  end if;
  if not new.client_visible then
    delete from public.notifications where subject_id = new.id and kind = any (v_for_clients);
  elsif old.name <> new.name then
    update public.notifications set title = new.name
      where subject_id = new.id and kind = any (v_for_clients);
  end if;
  if old.status = 'completed' and new.status <> 'completed' then
    delete from public.notifications
      where subject_id = new.id and kind = 'milestone_completed' and read_at is null;
  end if;
  if new.status = 'completed' or old.target_date is distinct from new.target_date then
    perform private.mark_read(array['milestone_overdue'], new.id);
  end if;

  select p.status into v_status from public.projects p where p.id = new.project_id;
  -- A plan still being drawn up is not news.
  if not new.client_visible or v_status = 'planning' then
    return null;
  end if;
  if new.status = 'completed' and old.status <> 'completed' then
    perform private.notify_client('milestone_completed', new.project_id, new.id, new.name, null,
      new.id || ':' || gen_random_uuid());
  elsif new.status <> 'completed' and old.target_date <> new.target_date then
    perform private.notify_client('milestone_moved', new.project_id, new.id, new.name,
      new.target_date::text, new.id || ':' || gen_random_uuid());
  end if;
  return null;
end $$;
create trigger notify after update or delete on public.milestones
  for each row execute function private.on_milestone_change();

create function private.on_project_status() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.notify_client('project_status', new.id, new.id, new.name, new.status,
    new.id || ':' || gen_random_uuid());
  return null;
end $$;
create trigger notify after update of status on public.projects
  for each row when (old.status is distinct from new.status)
  execute function private.on_project_status();

create function private.on_task_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    delete from public.notifications where subject_id = old.id and kind = 'task_assigned';
    return null;
  end if;
  if tg_op = 'UPDATE' then
    if old.assignee_id is not distinct from new.assignee_id then
      return null;
    end if;
    -- It is no longer theirs.
    delete from public.notifications where subject_id = new.id and kind = 'task_assigned'
      and user_id = old.assignee_id and read_at is null;
  end if;
  if new.assignee_id is not null and new.status <> 'completed' then
    perform private.notify(new.assignee_id, 'task_assigned', new.project_id, new.id, new.title,
      null, new.id || ':' || gen_random_uuid());
  end if;
  return null;
end $$;
create trigger notify after insert or update or delete on public.tasks
  for each row execute function private.on_task_change();

create function private.on_project_member() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.notify(new.user_id, 'project_assigned', new.project_id, new.project_id, p.name,
    new.role, new.project_id || ':' || gen_random_uuid())
  from public.projects p where p.id = new.project_id;
  return null;
end $$;
create trigger notify after insert on public.project_members
  for each row execute function private.on_project_member();
create trigger notify_lead after update of role on public.project_members
  for each row when (new.role = 'lead' and old.role <> 'lead')
  execute function private.on_project_member();

create function private.on_draft() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform private.notify(l, 'draft_ready', new.project_id, new.id,
      coalesce(new.output ->> 'title', 'Progress update'), null, new.id::text)
    from private.leads_of(new.project_id) l;
  elsif new.status <> 'pending' then
    perform private.mark_read(array['draft_ready'], new.id);
  end if;
  return null;
end $$;
create trigger notify after insert or update of status on public.ai_update_drafts
  for each row execute function private.on_draft();

create function private.on_job_dead() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.kind = 'email.send' then
    update public.email_deliveries
      set status = 'failed', error = new.last_error, finished_at = now()
      where id = (new.payload ->> 'delivery')::uuid and status = 'queued';
  end if;
  perform private.notify_failure(new.kind);
  return null;
end $$;
create trigger notify after update of status on public.processing_jobs
  for each row when (new.status = 'dead' and old.status <> 'dead')
  execute function private.on_job_dead();

-- Server only: the functions below trust their caller and must never be granted to users. -----

-- Finds what time, rather than a person, has made due. Safe to run as often as wanted.
create function public.queue_due_notices(p_now timestamptz default now()) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_today date := (p_now at time zone 'Asia/Kuala_Lumpur')::date;
  v_row record;
begin
  for v_row in
    select m.id, m.project_id, m.name, m.target_date
    from public.milestones m
    join public.projects p on p.id = m.project_id
    join public.client_organisations o on o.id = p.organisation_id
    where m.target_date < v_today and m.status <> 'completed' and p.archived_at is null
      and p.status in ('in_progress', 'awaiting_client', 'under_review')
      and o.status not in ('suspended', 'archived')
  loop
    perform private.notify(w, 'milestone_overdue', v_row.project_id, v_row.id, v_row.name,
      v_row.target_date::text, v_row.id || ':' || v_row.target_date)
    from (select private.leads_of(v_row.project_id) union select private.super_admins()) x (w);
  end loop;

  for v_row in
    select v.id, v.project_id, v.deliverable_id, v.due_date, d.title
    from public.deliverable_versions v join public.deliverables d on d.id = v.deliverable_id
    where v.status = 'submitted' and v.due_date between v_today and v_today + 2
      -- They have only just been told.
      and v.submitted_at < p_now - interval '1 day'
  loop
    perform private.notify_client('approval_due', v_row.project_id, v_row.deliverable_id,
      v_row.title, v_row.due_date::text, v_row.id::text, true);
  end loop;
end $$;

create function public.report_failure(p_what text) returns void
language sql security definer set search_path = '' as $$
  select private.notify_failure(p_what);
$$;

-- What an email needs, or nothing if it should no longer be sent.
create function public.prepare_email(p_delivery uuid)
returns table (email text, full_name text, kind text, project_id uuid, project text,
  subject_id uuid, detail text)
language plpgsql security definer set search_path = '' as $$
declare
  v_note public.notifications;
  v_role text;
begin
  select n.* into v_note from public.email_deliveries d
    join public.notifications n on n.id = d.notification_id
    where d.id = p_delivery and d.status in ('queued', 'failed') for update of d;
  if v_note.id is null then
    return;
  end if;
  -- They may have left, lost the project or changed their mind since.
  select s.role into v_role from public.staff_members s
    where s.user_id = v_note.user_id and s.status = 'active';
  if v_role is null
    or (v_role <> 'super_admin' and not exists (select 1 from public.project_members m
      where m.project_id = v_note.project_id and m.user_id = v_note.user_id))
    or exists (select 1 from public.notification_preferences f
      where f.user_id = v_note.user_id and private.email_group(v_note.kind) = any (f.muted))
  then
    update public.email_deliveries set status = 'skipped', finished_at = now()
      where id = p_delivery;
    return;
  end if;
  return query select f.email, f.full_name, v_note.kind, v_note.project_id, p.name,
      v_note.subject_id, v_note.detail
    from public.profiles f left join public.projects p on p.id = v_note.project_id
    where f.id = v_note.user_id;
end $$;

grant execute on function public.queue_due_notices(timestamptz), public.report_failure(text),
  public.prepare_email(uuid) to service_role;
