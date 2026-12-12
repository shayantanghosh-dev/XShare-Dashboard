select tablename, rowsecurity from pg_tables where schemaname='public';
select tablename, policyname, roles, cmd, qual, with_check from pg_policies where schemaname='public';
select table_name, grantee, privilege_type from information_schema.role_table_grants where table_schema='public' and grantee in ('anon','authenticated','service_role');
select table_name, column_name, data_type from information_schema.columns where table_schema='public' order by table_name, ordinal_position;
select tablename, indexdef from pg_indexes where schemaname='public';
