-- Record an explicit 18+ eligibility attestation at the database boundary.
-- This is an attestation, not identity-document or date-of-birth verification.
alter table public.profiles
  add column age_attested_at timestamptz;

comment on column public.profiles.age_attested_at is
  'Timestamp when this participant affirmed they were at least 18 on registration.';

drop function public.register(text, text, text, text, boolean, text);

create function public.register(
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

revoke execute on function public.register(text, text, text, text, boolean, boolean, text)
  from public, anon, authenticated;
grant execute on function public.register(text, text, text, text, boolean, boolean, text)
  to authenticated;
