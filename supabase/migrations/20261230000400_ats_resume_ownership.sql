-- Prevent a user from attaching another account's resume to an ATS report.
drop policy if exists "ats_all" on public.ats_reports;
create policy "ats_all" on public.ats_reports for all to authenticated
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and (resume_id is null or exists (
      select 1 from public.resumes r
      where r.id = resume_id and r.user_id = auth.uid()
    ))
  );
