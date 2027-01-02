-- Run after migrations in the test database, independent of any sample data.
do $$
declare
  target record;
  client text;
begin
  for target in
    select oid, relname, relrowsecurity, relkind from pg_class
    where relnamespace = 'public'::regnamespace and relkind in ('r','v')
      and relname <> 'local_migrations'
  loop
    if target.relkind = 'r' and not target.relrowsecurity then
      raise exception 'RLS disabled on %', target.relname;
    end if;
    foreach client in array array['anon','authenticated'] loop
      if has_table_privilege(client,target.oid,'SELECT, INSERT, UPDATE, DELETE') then
        raise exception '% has access to %',client,target.relname;
      end if;
    end loop;
  end loop;
  for target in
    select oid, proname from pg_proc where pronamespace = 'public'::regnamespace
      and proname like 'ev360\_%'
  loop
    foreach client in array array['anon','authenticated'] loop
      if has_function_privilege(client,target.oid,'EXECUTE') then
        raise exception '% may execute %',client,target.proname;
      end if;
    end loop;
  end loop;
end $$;
