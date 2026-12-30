-- Preserve the existing RLS policy while blocking cross-account resume references.
alter policy "ats_all" on public.ats_reports to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and (resume_id is null or exists (
      select 1 from public.resumes r
      where r.id = ats_reports.resume_id and r.user_id = (select auth.uid())
    ))
  );
-- Cover the foreign key used for resume/report lookup and cascading changes.
create index if not exists ats_reports_resume_id_idx on public.ats_reports(resume_id);
