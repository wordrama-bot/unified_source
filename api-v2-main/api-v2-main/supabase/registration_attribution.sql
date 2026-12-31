-- Run against staging first. Apply before deploying the API changes.
-- Keep attribution separate from public player profiles and legacy referral codes.
begin;

create table public._player_registration_sources (
  player_id uuid primary key references public._players(id) on delete cascade,
  source text not null check (source = btrim(source) and char_length(source) between 1 and 250),
  created_at timestamptz not null default now()
);

alter table public._player_registration_sources enable row level security;
revoke all on table public._player_registration_sources from public, anon, authenticated, service_role;
grant select, insert on table public._player_registration_sources to service_role;

-- SECURITY INVOKER: only the already trusted backend service role can call it.
-- The function is atomic; if source insertion fails, the player insertion rolls back.
create function public.create_player_with_registration_source(
  p_player_id uuid,
  p_username text,
  p_display_name text,
  p_first_name text,
  p_last_name text,
  p_profile_image text,
  p_source text
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
begin
  insert into public._players (
    id, username, display_name, first_name, last_name, profile_image
  )
  values (
    p_player_id, p_username, p_display_name, p_first_name, p_last_name, p_profile_image
  );

  insert into public._player_registration_sources (player_id, source)
  values (p_player_id, btrim(p_source));

  return p_player_id;
end;
$$;

revoke all on function public.create_player_with_registration_source(uuid, text, text, text, text, text, text)
  from public, anon, authenticated, service_role;
grant execute on function public.create_player_with_registration_source(uuid, text, text, text, text, text, text)
  to service_role;

notify pgrst, 'reload schema';

commit;
