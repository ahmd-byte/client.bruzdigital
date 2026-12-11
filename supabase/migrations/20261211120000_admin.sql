-- Admin tools: creating clients, status rules, and the client's own business profile.

-- Creates the organisation, its private notes and the first invitation together, or not at all.
create function public.create_client(
  p_name text, p_contact_name text, p_email text, p_token_hash text,
  p_phone text default null, p_industry text default null, p_notes text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if not private.is_super_admin() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  insert into public.client_organisations (name, industry)
    values (btrim(p_name), p_industry) returning id into v_id;
  insert into public.client_internal_notes (organisation_id, contact_name, contact_phone, notes)
    values (v_id, btrim(p_contact_name), p_phone, p_notes);
  -- The first person invited is the primary contact, so they may approve work.
  perform public.create_invitation('client', p_email, p_contact_name, p_token_hash, v_id, true);
  return v_id;
end $$;
grant execute on function public.create_client(text, text, text, text, text, text, text)
  to authenticated;

-- Clients may describe their own business, but not change their status.
create function public.update_business_profile(
  p_name text, p_industry text, p_description text, p_website text, p_objectives text
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := private.my_organisation_id();
begin
  if v_id is null then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  update public.client_organisations set name = btrim(p_name), industry = p_industry,
    description = p_description, website = p_website, objectives = p_objectives
    where id = v_id;
end $$;
grant execute on function public.update_business_profile(text, text, text, text, text)
  to authenticated;

create function private.check_organisation_status() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not (old.status || '>' || new.status) = any (array[
    'invited>active', 'invited>archived',
    'active>suspended', 'active>archived',
    'suspended>active', 'suspended>archived',
    'archived>active'
  ]) then
    raise exception 'A client cannot go from % to %', old.status, new.status
      using errcode = 'P0001';
  end if;
  if new.status = 'archived' then
    update public.invitations set revoked_at = now()
      where organisation_id = new.id and accepted_at is null and revoked_at is null;
  end if;
  return new;
end $$;

create trigger check_status before update of status on public.client_organisations
  for each row when (old.status is distinct from new.status)
  execute function private.check_organisation_status();
