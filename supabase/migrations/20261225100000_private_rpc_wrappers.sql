-- Keep the PostgREST-facing functions as SECURITY INVOKER wrappers.
-- Privileged write/read implementations live in the non-exposed private schema.
-- Authenticated callers receive USAGE + EXECUTE only for these four functions.
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create or replace function private.register(
  p_display_name text,
  p_country text,
  p_team_preference text,
  p_track text,
  p_kiro boolean,
  p_age_attested boolean,
  p_terms_version text
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
  s public.event_settings;
  current_status text;
begin
  if p_age_attested is not true then perform private.fail('age_attestation_required'); end if;

  select * into s from public.event_settings;
  select status into current_status from public.profiles where user_id = uid for no key update;
  if current_status = 'registered' then perform private.fail('already_registered'); end if;
  if current_status = 'disqualified' then perform private.fail('not_allowed'); end if;
  if not s.registration_open or now() < s.registration_opens_at or now() > s.registration_closes_at then
    perform private.fail('registration_closed');
  end if;
  if p_terms_version is distinct from s.terms_version then perform private.fail('terms_outdated'); end if;
  perform private.check_profile(p_team_preference, p_country);

  insert into public.profiles as p (user_id, display_name, country, team_preference, track_id,
    kiro_interest, terms_version, age_attested_at)
  values (uid, private.clean_name(p_display_name), nullif(btrim(p_country), ''),
    p_team_preference, private.track_id(p_track), coalesce(p_kiro, false), p_terms_version, now())
  on conflict (user_id) do update set
    display_name = excluded.display_name, country = excluded.country,
    team_preference = excluded.team_preference, track_id = excluded.track_id,
    kiro_interest = excluded.kiro_interest, terms_version = excluded.terms_version,
    terms_accepted_at = now(), age_attested_at = now(), status = 'registered', updated_at = now()
  where p.status = 'withdrawn';
  if not found then perform private.fail('already_registered'); end if;
end $$;

create or replace function private.update_profile(
  p_display_name text, p_country text, p_team_preference text, p_track text, p_kiro boolean
) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_participant();
begin
  perform private.check_profile(p_team_preference, p_country);
  if now() > (select submissions_close_at from public.event_settings)
     and private.track_id(p_track) is distinct from
         (select track_id from public.profiles where user_id = uid) then
    perform private.fail('track_locked');
  end if;
  update public.profiles set
    display_name = private.clean_name(p_display_name),
    country = nullif(btrim(p_country), ''),
    team_preference = p_team_preference,
    track_id = private.track_id(p_track),
    kiro_interest = coalesce(p_kiro, false),
    updated_at = now()
  where user_id = uid;
end $$;

create or replace function private.withdraw_registration() returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_participant();
begin
  update public.profiles set status = 'withdrawn', updated_at = now() where user_id = uid;
end $$;

create or replace function private.get_my_dashboard() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_user();
begin
  return jsonb_build_object(
    'email', (select lower(email::text) from auth.users where id = uid),
    'profile', (select to_jsonb(p) || jsonb_build_object('track', t.slug)
                from public.profiles p left join public.tracks t on t.id = p.track_id
                where p.user_id = uid),
    'settings', (select to_jsonb(s) from public.event_settings s),
    'registration_open', (select registration_open and now() between registration_opens_at
                          and registration_closes_at from public.event_settings));
end $$;

-- Private implementation functions are callable by authenticated only, and
-- private is not included in the project's exposed PostgREST schemas.
revoke execute on function
  private.register(text, text, text, text, boolean, boolean, text),
  private.update_profile(text, text, text, text, boolean),
  private.withdraw_registration(),
  private.get_my_dashboard()
  from public, anon, authenticated;
grant execute on function
  private.register(text, text, text, text, boolean, boolean, text),
  private.update_profile(text, text, text, text, boolean),
  private.withdraw_registration(),
  private.get_my_dashboard()
  to authenticated;

-- Public API functions no longer run with owner privileges.
create or replace function public.register(
  p_display_name text, p_country text, p_team_preference text, p_track text,
  p_kiro boolean, p_age_attested boolean, p_terms_version text
) returns void
language sql security invoker set search_path = '' as $$
  select private.register(p_display_name, p_country, p_team_preference, p_track,
                          p_kiro, p_age_attested, p_terms_version);
$$;

create or replace function public.update_profile(
  p_display_name text, p_country text, p_team_preference text, p_track text, p_kiro boolean
) returns void
language sql security invoker set search_path = '' as $$
  select private.update_profile(p_display_name, p_country, p_team_preference, p_track, p_kiro);
$$;

create or replace function public.withdraw_registration() returns void
language sql security invoker set search_path = '' as $$
  select private.withdraw_registration();
$$;

create or replace function public.get_my_dashboard() returns jsonb
language sql security invoker set search_path = '' as $$
  select private.get_my_dashboard();
$$;

revoke execute on function
  public.register(text, text, text, text, boolean, boolean, text),
  public.update_profile(text, text, text, text, boolean),
  public.withdraw_registration(),
  public.get_my_dashboard()
  from public, anon, authenticated;
grant execute on function
  public.register(text, text, text, text, boolean, boolean, text),
  public.update_profile(text, text, text, text, boolean),
  public.withdraw_registration(),
  public.get_my_dashboard()
  to authenticated;
