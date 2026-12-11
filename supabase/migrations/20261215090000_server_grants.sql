-- New Supabase projects give the server no access to new tables unless it is granted. Our jobs
-- need it, so say so rather than rely on a default. People's access is unchanged.
grant select, insert, update, delete on all tables in schema public to service_role;
alter default privileges in schema public
  grant select, insert, update, delete on tables to service_role;

-- Still append-only, even for the server.
revoke insert, update, delete, truncate on public.audit_logs from service_role;

-- The same for functions. Those meant for people still check who is asking.
grant execute on all functions in schema public to service_role;
alter default privileges in schema public grant execute on functions to service_role;
