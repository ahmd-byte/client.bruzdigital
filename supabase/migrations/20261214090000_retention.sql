-- Removes working copies nobody needs any more. Periods: SECURITY.md section 6.

create index on public.processing_jobs (finished_at) where status in ('done', 'dead');
create index on public.email_deliveries (finished_at);

-- Safe to run as often as wanted. Never touches anything a client can see, or the audit log.
create function public.tidy_up(p_now timestamptz default now()) returns void
language plpgsql security definer set search_path = '' as $$
begin
  -- What the AI was shown. A draft still waiting keeps it, because its reviewer needs it.
  update public.ai_generation_runs r set evidence = null, note = null
    where r.status <> 'queued' and r.created_at < p_now - interval '30 days'
      and (r.evidence is not null or r.note is not null)
      and not exists (select 1 from public.ai_update_drafts d
        where d.run_id = r.id and d.status = 'pending');

  -- Raw events that never got processed. The row stays, so a copied request is still recognised.
  update public.github_events set items = null, processed_at = p_now
    where items is not null and received_at < p_now - interval '90 days';

  delete from public.email_deliveries
    where status <> 'queued' and finished_at < p_now - interval '90 days';
  delete from public.processing_jobs
    where status in ('done', 'dead') and finished_at < p_now - interval '90 days';
end $$;
grant execute on function public.tidy_up(timestamptz) to service_role;
