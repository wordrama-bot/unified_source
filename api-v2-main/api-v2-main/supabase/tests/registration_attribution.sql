-- STAGING ONLY. Run after registration_attribution.sql from a privileged SQL editor.
-- All fixture writes roll back. No production execution.
begin;

do $$
declare
  fixture_id uuid := gen_random_uuid();
  rejected_id uuid := gen_random_uuid();
  fixture_name text := 'attrtest' || left(replace(fixture_id::text, '-', ''), 12);
  rejected_name text := 'attrtest' || left(replace(rejected_id::text, '-', ''), 12);
  source_value text;
  returned_id uuid;
  rejected boolean := false;
  client_role text;
begin
  foreach client_role in array array['anon','authenticated'] loop
    if has_table_privilege(client_role, 'public._player_registration_sources', 'SELECT')
      or has_table_privilege(client_role, 'public._player_registration_sources', 'INSERT')
      or has_table_privilege(client_role, 'public._player_registration_sources', 'UPDATE')
      or has_table_privilege(client_role, 'public._player_registration_sources', 'DELETE')
      or has_function_privilege(client_role,
        'public.create_player_with_registration_source(uuid,text,text,text,text,text,text)', 'EXECUTE')
    then
      raise exception 'Unexpected client access: %', client_role;
    end if;
  end loop;

  if not has_function_privilege('service_role',
    'public.create_player_with_registration_source(uuid,text,text,text,text,text,text)', 'EXECUTE')
    or not has_table_privilege('service_role', 'public._player_registration_sources', 'SELECT')
    or not has_table_privilege('service_role', 'public._player_registration_sources', 'INSERT')
  then
    raise exception 'Missing backend privilege';
  end if;

  insert into auth.users (id, email)
  values (fixture_id, fixture_name || '@example.invalid'),
         (rejected_id, rejected_name || '@example.invalid');

  returned_id := public.create_player_with_registration_source(
    fixture_id, fixture_name, fixture_name, null, null, null, '  TikTok / a friend  '
  );
  select source into source_value from public._player_registration_sources
    where player_id=fixture_id;

  if returned_id is distinct from fixture_id
    or source_value is distinct from 'TikTok / a friend'
  then
    raise exception 'Registration source did not persist';
  end if;

  begin
    perform public.create_player_with_registration_source(
      rejected_id, rejected_name, rejected_name, null, null, null, repeat('x', 251)
    );
  exception when check_violation then
    rejected := true;
  end;
  if not rejected or exists(select 1 from public._players where id=rejected_id) then
    raise exception 'Invalid source did not atomically roll back player';
  end if;

  delete from public._players where id=fixture_id;
  if exists(select 1 from public._player_registration_sources where player_id=fixture_id) then
    raise exception 'Player deletion did not cascade to source';
  end if;

  raise notice 'PASS: grants, storage, validation, atomic rollback and cascade';
end $$;

rollback;
