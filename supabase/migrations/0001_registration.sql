-- MUSITU Christmas Codefest: participant registration.
-- Teams, submissions, organiser tools and event email arrive in later migrations.
-- Clients may only read. Every write goes through the functions below.

create schema if not exists private;

create table public.event_settings (
  id boolean primary key default true check (id),
  registration_opens_at timestamptz not null,
  registration_closes_at timestamptz not null,
  -- Closed until the organiser opens it after staging acceptance (docs/LAUNCH.md).
  registration_open boolean not null default false,
  event_opens_at timestamptz not null,
  submissions_close_at timestamptz not null,
  judging_ends_at timestamptz not null,
  results_at timestamptz not null,
  terms_version text not null,
  check (registration_opens_at < registration_closes_at),
  check (event_opens_at < submissions_close_at),
  check (submissions_close_at <= judging_ends_at),
  check (judging_ends_at <= results_at)
);

create table public.tracks (
  id smallint primary key,
  slug text not null unique,
  name text not null
);

create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 2 and 60),
  country text check (char_length(country) <= 60),
  team_preference text not null check (team_preference in ('solo', 'form', 'join', 'undecided')),
  track_id smallint references public.tracks (id),
  kiro_interest boolean not null default false,
  status text not null default 'registered' check (status in ('registered', 'withdrawn', 'disqualified')),
  terms_version text not null,
  terms_accepted_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Supabase grants broad default privileges in "public": take them all back first.
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

grant select on public.event_settings, public.tracks to anon, authenticated;
grant select on public.profiles to authenticated;

alter table public.event_settings enable row level security;
alter table public.tracks enable row level security;
alter table public.profiles enable row level security;

create policy read_all on public.event_settings for select using (true);
create policy read_all on public.tracks for select using (true);
create policy read_own on public.profiles for select to authenticated using (user_id = auth.uid());

-- PROVISIONAL: the dates are approved; every time of day is not (docs/DECISIONS.md).
insert into public.event_settings (registration_opens_at, registration_closes_at, event_opens_at,
  submissions_close_at, judging_ends_at, results_at, terms_version)
values ('2026-12-24 00:00:00+02', '2027-01-09 23:59:59+02', '2027-01-02 00:00:00+02',
  '2027-01-09 23:59:59+02', '2027-01-12 17:00:00+02', '2027-01-12 18:00:00+02', 'draft-2026-12-24');

insert into public.tracks (id, slug, name) values
  (1, 'agentic-ai', 'Agentic AI'),
  (2, 'financial-intelligence', 'Financial Intelligence'),
  (3, 'ai-for-africa', 'AI for Africa'),
  (4, 'developer-infrastructure', 'Developer Infrastructure'),
  (5, 'responsible-ai', 'Responsible AI'),
  (6, 'enterprise-automation', 'Enterprise Automation'),
  (7, 'open-innovation', 'Open Innovation'),
  (8, 'social-impact', 'Education, Healthcare and Social Impact');

-- Errors are raised as short codes that the web app translates.
create function private.fail(code text) returns void
language plpgsql set search_path = '' as $$ begin raise exception '%', code using errcode = 'P0001'; end $$;

create function private.require_user() returns uuid
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then perform private.fail('not_signed_in'); end if;
  if not exists (select 1 from auth.users where id = auth.uid() and email_confirmed_at is not null) then
    perform private.fail('email_not_verified');
  end if;
  return auth.uid();
end $$;

-- Locks the caller's profile and requires an active registration.
create function private.require_participant() returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_user();
begin
  perform 1 from public.profiles where user_id = uid and status = 'registered' for no key update;
  if not found then perform private.fail('not_registered'); end if;
  return uid;
end $$;

-- Names will be shown to other people, so anything that reads as a link or markup is refused.
create function private.clean_name(value text) returns text
language plpgsql immutable set search_path = '' as $$
declare v text := regexp_replace(btrim(coalesce(value, '')), '\s+', ' ', 'g');
begin
  if char_length(v) < 2 or char_length(v) > 60
     or v ~* '([/<>@]|www\.|[[:cntrl:]]|[0-9]+\.[0-9]+\.[0-9]+)'
     -- Common web endings only, so that names such as "T.Moyo" are accepted.
     or v ~* '[[:alnum:]-]\.(com|net|org|info|biz|io|co|me|ai|app|dev|xyz|top|site|online|link|ru|ly|uk|za|zw|ke|ng)\y' then
    perform private.fail('invalid_name');
  end if;
  return v;
end $$;

create function private.track_id(p_slug text) returns smallint
language plpgsql stable security definer set search_path = '' as $$
declare t smallint;
begin
  if coalesce(p_slug, '') = '' then return null; end if;
  select id into t from public.tracks where slug = p_slug;
  if t is null then perform private.fail('invalid_track'); end if;
  return t;
end $$;

create function private.check_profile(p_team_preference text, p_country text) returns void
language plpgsql set search_path = '' as $$
begin
  if coalesce(p_team_preference, '') not in ('solo', 'form', 'join', 'undecided') then
    perform private.fail('invalid_team_preference');
  end if;
  if char_length(coalesce(p_country, '')) > 60 then perform private.fail('invalid_country'); end if;
end $$;

create function public.register(p_display_name text, p_country text, p_team_preference text,
  p_track text, p_kiro boolean, p_terms_version text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
  s public.event_settings;
  current_status text;
begin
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
    kiro_interest, terms_version)
  values (uid, private.clean_name(p_display_name), nullif(btrim(p_country), ''),
    p_team_preference, private.track_id(p_track), coalesce(p_kiro, false), p_terms_version)
  on conflict (user_id) do update set
    display_name = excluded.display_name, country = excluded.country,
    team_preference = excluded.team_preference, track_id = excluded.track_id,
    kiro_interest = excluded.kiro_interest, terms_version = excluded.terms_version,
    terms_accepted_at = now(), status = 'registered', updated_at = now()
  -- Only a withdrawn registration may be replaced, even by a simultaneous second request.
  where p.status = 'withdrawn';
  if not found then perform private.fail('already_registered'); end if;
end $$;

create function public.update_profile(p_display_name text, p_country text, p_team_preference text,
  p_track text, p_kiro boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_participant();
begin
  perform private.check_profile(p_team_preference, p_country);
  -- The track preference is fixed once submissions close: say so rather than ignore a change.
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

-- Withdrawal is always available, including after registration closes.
create function public.withdraw_registration() returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_participant();
begin
  update public.profiles set status = 'withdrawn', updated_at = now() where user_id = uid;
end $$;

-- Everything the dashboard needs, scoped to the caller.
create function public.get_my_dashboard() returns jsonb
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

-- Nothing is executable unless granted here.
revoke execute on all functions in schema public from public, anon, authenticated;
revoke execute on all functions in schema private from public, anon, authenticated;

grant execute on function
  public.register(text, text, text, text, boolean, text),
  public.update_profile(text, text, text, text, boolean),
  public.withdraw_registration(),
  public.get_my_dashboard()
  to authenticated;
