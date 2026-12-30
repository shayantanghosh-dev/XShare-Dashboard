\set ON_ERROR_STOP on
insert into auth.users values ('11111111-1111-1111-1111-111111111111'), ('22222222-2222-2222-2222-222222222222');
insert into public.resumes(id,user_id,title) values
 ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa','11111111-1111-1111-1111-111111111111','User A'),
 ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb','22222222-2222-2222-2222-222222222222','User B');
insert into public.jobs(url,title) values ('https://example.invalid/job','Fixture');
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',false);
do $$
begin
 if (select count(*) from public.resumes) <> 1 then raise exception 'RLS read leak'; end if;
 if (select count(*) from public.jobs) <> 1 then raise exception 'authenticated jobs inaccessible'; end if;
 begin
  insert into public.ats_reports(user_id,resume_id,score) values ('11111111-1111-1111-1111-111111111111','bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',50);
  raise exception 'cross-user resume reference accepted';
 exception when insufficient_privilege then null; end;
 begin
  insert into public.resumes(user_id,title) values ('22222222-2222-2222-2222-222222222222','unauthorized');
  raise exception 'cross-user insert accepted';
 exception when insufficient_privilege then null; end;
 begin
  insert into public.jobs(url,title) values ('https://example.invalid/bad','unauthorized');
  raise exception 'client job write accepted';
 exception when insufficient_privilege then null; end;
 insert into public.ats_reports(user_id,resume_id,score) values ('11111111-1111-1111-1111-111111111111','aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',80);
 if (select count(*) from public.ats_reports) <> 1 then raise exception 'own report unavailable'; end if;
end $$;
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222',false);
do $$ begin
 if (select count(*) from public.ats_reports) <> 0 then raise exception 'cross-user reports visible'; end if;
 if (select count(*) from public.resumes) <> 1 then raise exception 'resume isolation failed'; end if;
end $$;
reset role;
set role anon;
do $$ begin
 begin
  perform * from public.jobs;
  raise exception 'anonymous jobs visible';
 exception when insufficient_privilege then null; end;
end $$;
reset role;
