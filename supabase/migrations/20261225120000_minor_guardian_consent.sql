-- Secure minor eligibility, individual guardian consent, assent and audit.
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

alter table public.event_settings
  add column if not exists guardian_consent_version text not null default 'guardian-consent-2026-12-25-v1',
  add column if not exists participant_assent_version text not null default 'participant-assent-2026-12-25-v1',
  add column if not exists children_privacy_notice_version text not null default 'children-privacy-2026-12-25-v1';
update public.event_settings set
  guardian_consent_version='guardian-consent-2026-12-25-v1',
  participant_assent_version='participant-assent-2026-12-25-v1',
  children_privacy_notice_version='children-privacy-2026-12-25-v1'
where id=true;

comment on column public.profiles.age_attested_at is
  'Timestamp of affirmative age/eligibility attestation. Date of birth is kept only in private.participant_eligibility.';

create table private.guardian_consents (
  id uuid primary key default gen_random_uuid(),
  participant_email text not null check (participant_email=lower(btrim(participant_email))),
  participant_date_of_birth date not null,
  guardian_name text not null check (char_length(btrim(guardian_name)) between 2 and 120),
  guardian_email text not null check (guardian_email=lower(btrim(guardian_email))),
  guardian_phone text,
  relationship text not null check (relationship in ('parent','mother','father','legal_guardian')),
  status text not null default 'guardian_consent_pending'
    check (status in ('guardian_consent_pending','guardian_verification_required',
      'guardian_consent_verified','guardian_consent_rejected','guardian_consent_withdrawn')),
  guardian_authority_confirmed boolean not null default false,
  participation_consent_given boolean not null default false,
  privacy_notice_acknowledged boolean not null default false,
  consent_document_version text not null,
  privacy_notice_version text not null,
  guardian_consent_given_at timestamptz not null default now(),
  guardian_contact_verified_at timestamptz,
  verified_at timestamptz,
  rejected_at timestamptz,
  withdrawn_at timestamptz,
  reviewed_by uuid references auth.users(id) on delete set null,
  verification_method text check (verification_method in
    ('guardian_callback','independent_channel','guardian_visible_meeting','trusted_institutional_reference')),
  review_notes text check (review_notes is null or char_length(review_notes)<=1000),
  publicity_photo boolean not null default false,
  publicity_video boolean not null default false,
  publicity_marketing boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (participant_email<>guardian_email),
  check (status<>'guardian_consent_verified' or
    (guardian_authority_confirmed and participation_consent_given and privacy_notice_acknowledged
     and guardian_contact_verified_at is not null and verified_at is not null
     and reviewed_by is not null and verification_method is not null)),
  check (status<>'guardian_consent_withdrawn' or withdrawn_at is not null)
);
create unique index guardian_consents_one_active_per_participant on private.guardian_consents(participant_email)
  where status in ('guardian_consent_pending','guardian_verification_required','guardian_consent_verified');
create index guardian_consents_guardian_email_idx on private.guardian_consents(guardian_email);
create index guardian_consents_status_created_idx on private.guardian_consents(status,created_at);

create table private.guardian_consent_events (
  id uuid primary key default gen_random_uuid(),
  consent_id uuid not null references private.guardian_consents(id) on delete cascade,
  event_type text not null check (event_type in
    ('consent_submitted','contact_verified','review_verified','review_rejected','consent_withdrawn','publicity_updated')),
  actor_type text not null check (actor_type in ('guardian','participant','reviewer','system')),
  actor_user_id uuid references auth.users(id) on delete set null,
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata)='object'),
  created_at timestamptz not null default now()
);
create index guardian_consent_events_consent_created_idx on private.guardian_consent_events(consent_id,created_at);

create table private.guardian_consent_tokens (
  token_hash text primary key check (token_hash ~ '^[0-9a-f]{64}$'),
  consent_id uuid not null references private.guardian_consents(id) on delete cascade,
  purpose text not null check (purpose in ('contact','withdrawal','publicity')),
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);
create index guardian_consent_tokens_consent_idx on private.guardian_consent_tokens(consent_id,purpose,created_at desc);

create table private.guardian_request_rate_limits (
  rate_limit_key text primary key check (rate_limit_key ~ '^[0-9a-f]{64}$'),
  window_started_at timestamptz not null,
  attempts integer not null check (attempts>=1),
  updated_at timestamptz not null default now()
);

create table private.participant_eligibility (
  user_id uuid primary key references auth.users(id) on delete cascade,
  date_of_birth date not null,
  age_band text not null check (age_band in ('adult','minor')),
  guardian_consent_id uuid references private.guardian_consents(id) on delete restrict,
  registration_date date not null,
  active boolean not null default true,
  checked_at timestamptz not null default now(),
  check ((age_band='adult' and guardian_consent_id is null) or
         (age_band='minor' and guardian_consent_id is not null))
);
create index participant_eligibility_guardian_idx on private.participant_eligibility(guardian_consent_id);

create table private.participant_assents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  guardian_consent_id uuid not null references private.guardian_consents(id) on delete restrict,
  document_version text not null,
  assented_at timestamptz not null default now()
);
create index participant_assents_user_created_idx on private.participant_assents(user_id,assented_at desc);

do $$
declare t text;
begin
  foreach t in array array['guardian_consents','guardian_consent_events','guardian_consent_tokens',
    'guardian_request_rate_limits','participant_eligibility','participant_assents'] loop
    execute format('alter table private.%I enable row level security',t);
    execute format('alter table private.%I force row level security',t);
    execute format('revoke all on table private.%I from public, anon, authenticated, service_role',t);
    execute format('create policy %I on private.%I for all to service_role using (true) with check (true)',t||'_service_role_only',t);
  end loop;
end $$;
revoke all on schema private from public,anon;
grant usage on schema private to authenticated,service_role;

create or replace function private.guardian_rate_limit_hit(p_key text)
returns boolean language plpgsql security definer set search_path='' as $$
declare n integer;
begin
  if p_key is null or p_key !~ '^[0-9a-f]{64}$' then perform private.fail('invalid_request'); end if;
  insert into private.guardian_request_rate_limits as r(rate_limit_key,window_started_at,attempts)
    values(p_key,now(),1)
  on conflict(rate_limit_key) do update set
    window_started_at=case when r.window_started_at<now()-interval '1 hour' then now() else r.window_started_at end,
    attempts=case when r.window_started_at<now()-interval '1 hour' then 1 else r.attempts+1 end,
    updated_at=now()
  returning attempts into n;
  return n>5;
end $$;

create or replace function private.guardian_consent_start(
  p_participant_email text,p_participant_date_of_birth date,p_guardian_name text,p_guardian_email text,
  p_guardian_phone text,p_relationship text,p_authority_confirmed boolean,p_participation_consent boolean,
  p_privacy_notice_acknowledged boolean,p_consent_version text,p_privacy_version text,
  p_photo boolean,p_video boolean,p_marketing boolean,p_token text,p_rate_limit_key text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  pe text:=lower(btrim(coalesce(p_participant_email,'')));
  ge text:=lower(btrim(coalesce(p_guardian_email,'')));
  today date:=(now() at time zone 'Africa/Harare')::date;
  age_years integer;
  settings public.event_settings;
  request_id uuid;
  expiry timestamptz:=now()+interval '24 hours';
begin
  select * into settings from public.event_settings where id=true;
  if not found or not settings.registration_open or now()<settings.registration_opens_at or now()>settings.registration_closes_at
    then perform private.fail('registration_closed'); end if;
  if p_participant_date_of_birth is null then perform private.fail('date_of_birth_required'); end if;
  age_years:=extract(year from age(today,p_participant_date_of_birth))::integer;
  if age_years<13 then perform private.fail('under13_ineligible'); end if;
  if age_years>17 then perform private.fail('guardian_consent_not_required'); end if;
  if pe='' or pe !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
     or ge='' or ge !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' or pe=ge
     then perform private.fail('invalid_guardian_contact'); end if;
  if char_length(btrim(coalesce(p_guardian_name,''))) not between 2 and 120
     or p_relationship not in ('parent','mother','father','legal_guardian')
     then perform private.fail('invalid_guardian_details'); end if;
  -- The participant may request a guardian link, but cannot give consent on the guardian's behalf.
  if p_consent_version is distinct from settings.guardian_consent_version
     or p_privacy_version is distinct from settings.children_privacy_notice_version
     then perform private.fail('consent_documents_outdated'); end if;
  if p_token is null or char_length(p_token)<48 or char_length(p_token)>256
     then perform private.fail('invalid_verification_token'); end if;
  if private.guardian_rate_limit_hit(p_rate_limit_key)
     then return jsonb_build_object('rate_limited',true); end if;
  if exists(select 1 from private.guardian_consents where participant_email=pe
     and status in ('guardian_consent_pending','guardian_verification_required','guardian_consent_verified'))
     then perform private.fail('guardian_request_exists'); end if;

  insert into private.guardian_consents(participant_email,participant_date_of_birth,guardian_name,guardian_email,
    guardian_phone,relationship,guardian_authority_confirmed,participation_consent_given,privacy_notice_acknowledged,
    consent_document_version,privacy_notice_version,publicity_photo,publicity_video,publicity_marketing)
  values(pe,p_participant_date_of_birth,btrim(p_guardian_name),ge,nullif(btrim(coalesce(p_guardian_phone,'')),''),
    p_relationship,false,false,false,p_consent_version,p_privacy_version,false,false,false)
  returning id into request_id;
  insert into private.guardian_consent_tokens(token_hash,consent_id,purpose,expires_at)
  values(encode(extensions.digest(p_token,'sha256'),'hex'),request_id,'contact',expiry);
  insert into private.guardian_consent_events(consent_id,event_type,actor_type,metadata)
  values(request_id,'consent_submitted','guardian',jsonb_build_object('consent_version',p_consent_version,
    'privacy_notice_version',p_privacy_version,'status','guardian_consent_pending'));
  return jsonb_build_object('request_id',request_id,'expires_at',expiry,'status','guardian_consent_pending');
end $$;

create or replace function private.guardian_confirm_contact(p_token text,p_authority_confirmed boolean,p_participation_consent boolean,p_privacy_notice_acknowledged boolean,p_photo boolean,p_video boolean,p_marketing boolean)
returns jsonb language plpgsql security definer set search_path='' as $function$
declare tok private.guardian_consent_tokens; c private.guardian_consents;
begin
  if p_token is null or char_length(p_token)<48 then perform private.fail('invalid_verification_token'); end if;
  if p_authority_confirmed is not true or p_participation_consent is not true or p_privacy_notice_acknowledged is not true
    then perform private.fail('guardian_consent_required'); end if;
  select * into tok from private.guardian_consent_tokens
   where token_hash=encode(extensions.digest(p_token,'sha256'),'hex') and purpose='contact' for update;
  if not found or tok.consumed_at is not null or tok.expires_at<=now()
    then perform private.fail('verification_token_expired_or_used'); end if;
  update private.guardian_consent_tokens set consumed_at=now() where token_hash=tok.token_hash;
  update private.guardian_consents set status='guardian_verification_required',guardian_authority_confirmed=true,
    participation_consent_given=true,privacy_notice_acknowledged=true,publicity_photo=coalesce(p_photo,false),
    publicity_video=coalesce(p_video,false),publicity_marketing=coalesce(p_marketing,false),guardian_contact_verified_at=now(),updated_at=now()
   where id=tok.consent_id and status='guardian_consent_pending' returning * into c;
  if not found then perform private.fail('guardian_request_not_pending'); end if;
  insert into private.guardian_consent_events(consent_id,event_type,actor_type,metadata)
   values(c.id,'contact_verified','guardian',jsonb_build_object('status',c.status,'email_ownership_verified',true,
     'authority_confirmed',true,'participation_consent_given',true,'privacy_notice_acknowledged',true,
     'publicity_photo',c.publicity_photo,'publicity_video',c.publicity_video,'publicity_marketing',c.publicity_marketing));
  return jsonb_build_object('request_id',c.id,'status',c.status,'next_step','independent_human_guardianship_review');
end $function$;

create or replace function private.guardian_consent_review(
  p_consent_id uuid,p_decision text,p_method text,p_notes text,p_reviewer_id uuid
) returns void language plpgsql security definer set search_path='' as $$
declare c private.guardian_consents;
begin
  if p_decision not in ('verified','rejected')
    or p_method not in ('guardian_callback','independent_channel','guardian_visible_meeting','trusted_institutional_reference')
    or p_reviewer_id is null or char_length(btrim(coalesce(p_notes,'')))<12 or char_length(p_notes)>1000
    then perform private.fail('invalid_guardian_review'); end if;
  if not exists(select 1 from auth.users where id=p_reviewer_id) then perform private.fail('reviewer_not_found'); end if;
  select * into c from private.guardian_consents where id=p_consent_id for update;
  if not found or c.status<>'guardian_verification_required' or c.guardian_contact_verified_at is null
    then perform private.fail('guardian_verification_required'); end if;
  if exists(select 1 from auth.users where id=p_reviewer_id and lower(email::text)=c.guardian_email)
    then perform private.fail('reviewer_conflict_of_interest'); end if;
  if p_decision='verified' then
    update private.guardian_consents set status='guardian_consent_verified',verified_at=now(),
      reviewed_by=p_reviewer_id,verification_method=p_method,review_notes=btrim(p_notes),updated_at=now()
    where id=p_consent_id;
    insert into private.guardian_consent_events(consent_id,event_type,actor_type,actor_user_id,metadata)
      values(p_consent_id,'review_verified','reviewer',p_reviewer_id,
        jsonb_build_object('method',p_method,'status','guardian_consent_verified'));
  else
    update private.guardian_consents set status='guardian_consent_rejected',rejected_at=now(),
      reviewed_by=p_reviewer_id,verification_method=p_method,review_notes=btrim(p_notes),updated_at=now()
    where id=p_consent_id;
    insert into private.guardian_consent_events(consent_id,event_type,actor_type,actor_user_id,metadata)
      values(p_consent_id,'review_rejected','reviewer',p_reviewer_id,
        jsonb_build_object('method',p_method,'status','guardian_consent_rejected'));
  end if;
end $$;

create or replace function private.guardian_withdrawal_start(p_id uuid,p_email text,p_token text,p_rate_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c private.guardian_consents; expiry timestamptz:=now()+interval '24 hours';
begin
  if private.guardian_rate_limit_hit(p_rate_key) then return jsonb_build_object('rate_limited',true); end if;
  select * into c from private.guardian_consents where id=p_id and guardian_email=lower(btrim(coalesce(p_email,''))) for update;
  if not found or c.status in ('guardian_consent_rejected','guardian_consent_withdrawn')
    then perform private.fail('guardian_request_not_found'); end if;
  if p_token is null or char_length(p_token)<48 then perform private.fail('invalid_verification_token'); end if;
  insert into private.guardian_consent_tokens(token_hash,consent_id,purpose,expires_at)
    values(encode(extensions.digest(p_token,'sha256'),'hex'),p_id,'withdrawal',expiry);
  return jsonb_build_object('request_id',p_id,'expires_at',expiry);
end $$;

create or replace function private.guardian_confirm_withdrawal(p_token text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare tok private.guardian_consent_tokens; c private.guardian_consents;
begin
  select * into tok from private.guardian_consent_tokens
   where token_hash=encode(extensions.digest(p_token,'sha256'),'hex') and purpose='withdrawal' for update;
  if not found or tok.consumed_at is not null or tok.expires_at<=now()
    then perform private.fail('verification_token_expired_or_used'); end if;
  update private.guardian_consent_tokens set consumed_at=now() where token_hash=tok.token_hash;
  update private.guardian_consents set status='guardian_consent_withdrawn',withdrawn_at=now(),updated_at=now()
    where id=tok.consent_id and status not in ('guardian_consent_withdrawn','guardian_consent_rejected')
    returning * into c;
  if not found then perform private.fail('guardian_consent_not_withdrawable'); end if;
  update private.participant_eligibility set active=false where guardian_consent_id=c.id;
  update public.profiles set status='withdrawn',updated_at=now()
   where user_id in (select user_id from private.participant_eligibility where guardian_consent_id=c.id);
  insert into private.guardian_consent_events(consent_id,event_type,actor_type,metadata)
   values(c.id,'consent_withdrawn','guardian',jsonb_build_object('status',c.status,'eligibility_revoked',true));
  return jsonb_build_object('status','guardian_consent_withdrawn','eligibility_revoked',true);
end $$;

create or replace function private.guardian_publicity_start(p_id uuid,p_email text,p_token text,p_rate_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c private.guardian_consents; expiry timestamptz:=now()+interval '24 hours';
begin
  if private.guardian_rate_limit_hit(p_rate_key) then return jsonb_build_object('rate_limited',true); end if;
  select * into c from private.guardian_consents where id=p_id and guardian_email=lower(btrim(coalesce(p_email,'')))
   and status='guardian_consent_verified' for update;
  if not found then perform private.fail('guardian_request_not_found'); end if;
  if p_token is null or char_length(p_token)<48 then perform private.fail('invalid_verification_token'); end if;
  insert into private.guardian_consent_tokens(token_hash,consent_id,purpose,expires_at)
   values(encode(extensions.digest(p_token,'sha256'),'hex'),p_id,'publicity',expiry);
  return jsonb_build_object('request_id',p_id,'expires_at',expiry);
end $$;

create or replace function private.guardian_confirm_publicity(p_token text,p_photo boolean,p_video boolean,p_marketing boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare tok private.guardian_consent_tokens; c private.guardian_consents;
begin
  select * into tok from private.guardian_consent_tokens
   where token_hash=encode(extensions.digest(p_token,'sha256'),'hex') and purpose='publicity' for update;
  if not found or tok.consumed_at is not null or tok.expires_at<=now()
    then perform private.fail('verification_token_expired_or_used'); end if;
  update private.guardian_consent_tokens set consumed_at=now() where token_hash=tok.token_hash;
  update private.guardian_consents set publicity_photo=coalesce(p_photo,false),
   publicity_video=coalesce(p_video,false),publicity_marketing=coalesce(p_marketing,false),updated_at=now()
   where id=tok.consent_id and status='guardian_consent_verified' returning * into c;
  if not found then perform private.fail('guardian_consent_not_active'); end if;
  insert into private.guardian_consent_events(consent_id,event_type,actor_type,metadata)
   values(c.id,'publicity_updated','guardian',jsonb_build_object('photo',c.publicity_photo,'video',c.publicity_video,
     'marketing',c.publicity_marketing));
  return jsonb_build_object('status',c.status,'publicity_photo',c.publicity_photo,
   'publicity_video',c.publicity_video,'publicity_marketing',c.publicity_marketing);
end $$;

drop function if exists public.register(text,text,text,text,boolean,boolean,text);
drop function if exists private.register(text,text,text,text,boolean,boolean,text);

create or replace function private.register(
  p_name text,p_country text,p_preference text,p_track text,p_kiro boolean,p_age_attested boolean,
  p_dob date,p_assent boolean,p_assent_version text,p_terms_version text
) returns void language plpgsql security definer set search_path='' as $$
declare
  uid uuid:=private.require_user();
  v_email text;
  today date:=(now() at time zone 'Africa/Harare')::date;
  years_old integer;
  band text;
  g private.guardian_consents;
  settings public.event_settings;
  old_status text;
begin
  if p_age_attested is not true then perform private.fail('age_attestation_required'); end if;
  if p_dob is null then perform private.fail('date_of_birth_required'); end if;
  years_old:=extract(year from age(today,p_dob))::integer;
  if years_old<13 then perform private.fail('under13_ineligible'); end if;
  if years_old>120 then perform private.fail('invalid_date_of_birth'); end if;
  select lower(email::text) into v_email from auth.users where id=uid;
  select * into settings from public.event_settings where id=true;
  select status into old_status from public.profiles where user_id=uid for no key update;
  if old_status='registered' then perform private.fail('already_registered'); end if;
  if old_status='disqualified' then perform private.fail('not_allowed'); end if;
  if not settings.registration_open or now()<settings.registration_opens_at or now()>settings.registration_closes_at
    then perform private.fail('registration_closed'); end if;
  if p_terms_version is distinct from settings.terms_version then perform private.fail('terms_outdated'); end if;
  perform private.check_profile(p_preference,p_country);

  if years_old between 13 and 17 then
    band:='minor';
    select * into g from private.guardian_consents
     where participant_email=v_email and participant_date_of_birth=p_dob
       and status='guardian_consent_verified' and guardian_contact_verified_at is not null
       and verified_at is not null and withdrawn_at is null
     order by verified_at desc limit 1 for update;
    if not found then
      if exists(select 1 from private.guardian_consents where participant_email=v_email and status='guardian_consent_rejected')
        then perform private.fail('guardian_consent_rejected');
      elsif exists(select 1 from private.guardian_consents where participant_email=v_email
        and status in ('guardian_consent_pending','guardian_verification_required'))
        then perform private.fail('guardian_verification_pending');
      elsif exists(select 1 from private.guardian_consents where participant_email=v_email and status='guardian_consent_withdrawn')
        then perform private.fail('guardian_consent_withdrawn');
      else perform private.fail('guardian_consent_required'); end if;
    end if;
    if p_assent is not true then perform private.fail('participant_assent_required'); end if;
    if p_assent_version is distinct from settings.participant_assent_version
      then perform private.fail('assent_documents_outdated'); end if;
  else
    band:='adult';
  end if;

  insert into private.participant_eligibility(user_id,date_of_birth,age_band,guardian_consent_id,registration_date,active,checked_at)
   values(uid,p_dob,band,case when band='minor' then g.id else null end,today,true,now())
  on conflict(user_id) do update set date_of_birth=excluded.date_of_birth,age_band=excluded.age_band,
   guardian_consent_id=excluded.guardian_consent_id,registration_date=excluded.registration_date,active=true,checked_at=now();
  if band='minor' then
    insert into private.participant_assents(user_id,guardian_consent_id,document_version,assented_at)
     values(uid,g.id,p_assent_version,now());
  end if;

  insert into public.profiles as p(user_id,display_name,country,team_preference,track_id,kiro_interest,terms_version,age_attested_at)
   values(uid,private.clean_name(p_name),nullif(btrim(p_country),''),p_preference,private.track_id(p_track),
     coalesce(p_kiro,false),p_terms_version,now())
  on conflict(user_id) do update set display_name=excluded.display_name,country=excluded.country,
   team_preference=excluded.team_preference,track_id=excluded.track_id,kiro_interest=excluded.kiro_interest,
   terms_version=excluded.terms_version,terms_accepted_at=now(),age_attested_at=now(),status='registered',updated_at=now()
   where p.status='withdrawn';
  if not found then perform private.fail('already_registered'); end if;
end $$;

create or replace function private.get_my_dashboard()
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=private.require_user(); em text;
begin
  select lower(email::text) into em from auth.users where id=uid;
  return jsonb_build_object(
    'email',em,
    'profile',(select to_jsonb(p)||jsonb_build_object('track',t.slug) from public.profiles p
      left join public.tracks t on t.id=p.track_id where p.user_id=uid),
    'eligibility',(select jsonb_build_object('age_band',e.age_band,'active',e.active,'registration_date',e.registration_date)
      from private.participant_eligibility e where e.user_id=uid),
    'guardian_consent_status',(select g.status from private.guardian_consents g
      where g.participant_email=em order by g.created_at desc limit 1),
    'settings',(select to_jsonb(s) from public.event_settings s where id=true),
    'registration_open',(select registration_open and now() between registration_opens_at and registration_closes_at
      from public.event_settings where id=true)
  );
end $$;

create or replace function private.assert_team_members_eligible(p_user_ids uuid[])
returns void language plpgsql security definer set search_path='' as $$
declare total integer; valid integer;
begin
  if p_user_ids is null or cardinality(p_user_ids)<1 or cardinality(p_user_ids)>4
    or array_position(p_user_ids,null) is not null then perform private.fail('invalid_team_members'); end if;
  select count(distinct member_id) into total from unnest(p_user_ids) as u(member_id);
  if total<>cardinality(p_user_ids) then perform private.fail('duplicate_team_member'); end if;
  select count(*) into valid from unnest(p_user_ids) as members(user_id)
   join public.profiles p on p.user_id=members.user_id and p.status='registered'
   join private.participant_eligibility e on e.user_id=p.user_id and e.active
   where e.age_band='adult' or (e.age_band='minor' and exists(
     select 1 from private.guardian_consents g join private.participant_assents a
       on a.user_id=e.user_id and a.guardian_consent_id=g.id
     where g.id=e.guardian_consent_id and g.status='guardian_consent_verified' and g.withdrawn_at is null));
  if valid<>cardinality(p_user_ids) then perform private.fail('team_member_ineligible'); end if;
end $$;

create or replace function public.register(
  p_name text,p_country text,p_preference text,p_track text,p_kiro boolean,p_age_attested boolean,
  p_dob date,p_assent boolean,p_assent_version text,p_terms_version text
) returns void language sql security invoker set search_path='' as $$
  select private.register(p_name,p_country,p_preference,p_track,p_kiro,p_age_attested,p_dob,p_assent,p_assent_version,p_terms_version);
$$;
create or replace function public.get_my_dashboard()
returns jsonb language sql security invoker set search_path='' as $$ select private.get_my_dashboard(); $$;

create or replace function public.guardian_consent_start(
 p_participant_email text,p_participant_date_of_birth date,p_guardian_name text,p_guardian_email text,
 p_guardian_phone text,p_relationship text,p_authority_confirmed boolean,p_participation_consent boolean,
 p_privacy_notice_acknowledged boolean,p_consent_version text,p_privacy_version text,p_photo boolean,p_video boolean,
 p_marketing boolean,p_token text,p_rate_limit_key text
) returns jsonb language sql security definer set search_path='' as $$
 select private.guardian_consent_start(p_participant_email,p_participant_date_of_birth,p_guardian_name,p_guardian_email,
 p_guardian_phone,p_relationship,p_authority_confirmed,p_participation_consent,p_privacy_notice_acknowledged,
 p_consent_version,p_privacy_version,p_photo,p_video,p_marketing,p_token,p_rate_limit_key);
$$;
create or replace function public.guardian_consent_review(
 p_consent_id uuid,p_decision text,p_method text,p_notes text,p_reviewer_id uuid
) returns void language sql security definer set search_path='' as $$
 select private.guardian_consent_review(p_consent_id,p_decision,p_method,p_notes,p_reviewer_id);
$$;
create or replace function public.guardian_confirm_contact(p_token text,p_authority_confirmed boolean,p_participation_consent boolean,p_privacy_notice_acknowledged boolean,p_photo boolean,p_video boolean,p_marketing boolean)
returns jsonb language sql security definer set search_path='' as $function$ select private.guardian_confirm_contact(p_token,p_authority_confirmed,p_participation_consent,p_privacy_notice_acknowledged,p_photo,p_video,p_marketing); $function$;
create or replace function public.guardian_withdrawal_start(p_id uuid,p_email text,p_token text,p_rate_key text)
returns jsonb language sql security definer set search_path='' as $$ select private.guardian_withdrawal_start(p_id,p_email,p_token,p_rate_key); $$;
create or replace function public.guardian_confirm_withdrawal(p_token text)
returns jsonb language sql security definer set search_path='' as $$ select private.guardian_confirm_withdrawal(p_token); $$;
create or replace function public.guardian_publicity_start(p_id uuid,p_email text,p_token text,p_rate_key text)
returns jsonb language sql security definer set search_path='' as $$ select private.guardian_publicity_start(p_id,p_email,p_token,p_rate_key); $$;
create or replace function public.guardian_confirm_publicity(p_token text,p_photo boolean,p_video boolean,p_marketing boolean)
returns jsonb language sql security definer set search_path='' as $$ select private.guardian_confirm_publicity(p_token,p_photo,p_video,p_marketing); $$;

revoke execute on function private.guardian_rate_limit_hit(text),
 private.guardian_consent_start(text,date,text,text,text,text,boolean,boolean,boolean,text,text,boolean,boolean,boolean,text,text),
 private.guardian_confirm_contact(text,boolean,boolean,boolean,boolean,boolean,boolean),private.guardian_consent_review(uuid,text,text,text,uuid),
 private.guardian_withdrawal_start(uuid,text,text,text),private.guardian_confirm_withdrawal(text),
 private.guardian_publicity_start(uuid,text,text,text),private.guardian_confirm_publicity(text,boolean,boolean,boolean),
 private.assert_team_members_eligible(uuid[]) from public,anon,authenticated,service_role;
grant execute on function private.guardian_rate_limit_hit(text),
 private.guardian_consent_start(text,date,text,text,text,text,boolean,boolean,boolean,text,text,boolean,boolean,boolean,text,text),
 private.guardian_confirm_contact(text,boolean,boolean,boolean,boolean,boolean,boolean),private.guardian_withdrawal_start(uuid,text,text,text),
 private.guardian_confirm_withdrawal(text),private.guardian_publicity_start(uuid,text,text,text),
 private.guardian_confirm_publicity(text,boolean,boolean,boolean) to service_role;
grant execute on function private.guardian_consent_review(uuid,text,text,text,uuid) to postgres;
grant execute on function private.assert_team_members_eligible(uuid[]) to postgres;
grant execute on function private.register(text,text,text,text,boolean,boolean,date,boolean,text,text),
 private.get_my_dashboard() to authenticated;

revoke execute on function public.register(text,text,text,text,boolean,boolean,date,boolean,text,text),
 public.get_my_dashboard(),
 public.guardian_consent_review(uuid,text,text,text,uuid),
 public.guardian_consent_start(text,date,text,text,text,text,boolean,boolean,boolean,text,text,boolean,boolean,boolean,text,text),
 public.guardian_confirm_contact(text,boolean,boolean,boolean,boolean,boolean,boolean),public.guardian_withdrawal_start(uuid,text,text,text),
 public.guardian_confirm_withdrawal(text),public.guardian_publicity_start(uuid,text,text,text),
 public.guardian_confirm_publicity(text,boolean,boolean,boolean) from public,anon,authenticated,service_role;
grant execute on function public.register(text,text,text,text,boolean,boolean,date,boolean,text,text),
 public.get_my_dashboard() to authenticated;
grant execute on function
 public.guardian_consent_start(text,date,text,text,text,text,boolean,boolean,boolean,text,text,boolean,boolean,boolean,text,text),
 public.guardian_confirm_contact(text,boolean,boolean,boolean,boolean,boolean,boolean),public.guardian_withdrawal_start(uuid,text,text,text),
 public.guardian_confirm_withdrawal(text),public.guardian_publicity_start(uuid,text,text,text),
 public.guardian_confirm_publicity(text,boolean,boolean,boolean) to service_role;

comment on table private.guardian_consents is 'Restricted guardian consent; never exposed via public REST tables or participant profiles.';
comment on table private.guardian_consent_events is 'Restricted state audit; metadata must not contain DOB, contact details, tokens or ID documents.';
comment on table private.guardian_consent_tokens is 'Stores token hashes only; tokens are purpose-bound, expiring and single-use.';
comment on table private.participant_eligibility is 'Private age/eligibility facts; DOB is never included in public profiles or dashboard payloads.';


-- Guardian endpoints are server-only. A trusted Edge Function generates tokens,
-- sends messages and invokes these wrappers with the service-role credential.
-- Never expose raw token operations to browser roles.
revoke execute on function
 public.guardian_consent_start(text,date,text,text,text,text,boolean,boolean,boolean,text,text,boolean,boolean,boolean,text,text),
 public.guardian_confirm_contact(text,boolean,boolean,boolean,boolean,boolean,boolean),
 public.guardian_withdrawal_start(uuid,text,text,text),
 public.guardian_confirm_withdrawal(text),
 public.guardian_publicity_start(uuid,text,text,text),
 public.guardian_confirm_publicity(text,boolean,boolean,boolean)
 from public,anon,authenticated,service_role;
grant execute on function
 public.guardian_consent_review(uuid,text,text,text,uuid),
 public.guardian_consent_start(text,date,text,text,text,text,boolean,boolean,boolean,text,text,boolean,boolean,boolean,text,text),
 public.guardian_confirm_contact(text,boolean,boolean,boolean,boolean,boolean,boolean),
 public.guardian_withdrawal_start(uuid,text,text,text),
 public.guardian_confirm_withdrawal(text),
 public.guardian_publicity_start(uuid,text,text,text),
 public.guardian_confirm_publicity(text,boolean,boolean,boolean)
 to service_role;


-- Reviewer queue is server-only. Reviewer identity is derived from verified app_metadata by the Edge Function.
create or replace function private.guardian_review_queue()
returns jsonb language sql security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',g.id,'participant_email',g.participant_email,'guardian_name',g.guardian_name,
    'guardian_email',g.guardian_email,'relationship',g.relationship,
    'guardian_contact_verified_at',g.guardian_contact_verified_at,'created_at',g.created_at
  ) order by g.created_at),'[]'::jsonb)
  from private.guardian_consents g where g.status='guardian_verification_required'
$$;
create or replace function public.guardian_review_queue()
returns jsonb language sql security definer set search_path='' as $$
  select private.guardian_review_queue();
$$;
revoke execute on function private.guardian_review_queue() from public,anon,authenticated,service_role;
grant execute on function private.guardian_review_queue() to postgres;
revoke execute on function public.guardian_review_queue() from public,anon,authenticated,service_role;
grant execute on function public.guardian_review_queue() to service_role;
-- The Edge Function invokes the reviewer wrapper with the service-role client.
-- Keep this wrapper unavailable to browser roles; reviewer authorization is checked in the Edge Function.
grant execute on function public.guardian_consent_review(uuid,text,text,text,uuid) to service_role;

