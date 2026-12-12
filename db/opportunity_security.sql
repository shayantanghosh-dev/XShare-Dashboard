-- Review before applying to an existing database; intentionally makes opportunities read-only to clients.
begin;
do $$
declare t text;
begin
 foreach t in array array['hackathons','internships','scholarships','jobs'] loop
  execute format('alter table public.%I enable row level security', t);
  execute format('revoke all on public.%I from public, anon, authenticated', t);
  execute format('grant select on public.%I to authenticated', t);
  execute format('grant select, insert, update on public.%I to service_role', t);
  execute format('drop policy if exists xshare_authenticated_read on public.%I', t);
  execute format('create policy xshare_authenticated_read on public.%I for select to authenticated using (true)', t);
 end loop;
end $$;
commit;
