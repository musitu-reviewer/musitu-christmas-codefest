-- Open only the guardian-request RPC independently of participant registration.
alter table public.event_settings
  add column if not exists guardian_consent_requests_open boolean not null default false;

comment on column public.event_settings.guardian_consent_requests_open is
  'Independent switch for guardian-consent requests; never grants participant registration permission.';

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
  if not found or not (
    (settings.registration_open and now()>=settings.registration_opens_at and now()<=settings.registration_closes_at)
    or settings.guardian_consent_requests_open
  ) then perform private.fail('registration_closed'); end if;
  if p_participant_date_of_birth is null then perform private.fail('date_of_birth_required'); end if;
  age_years:=extract(year from age(today,p_participant_date_of_birth))::integer;
  if age_years<13 then perform private.fail('under13_ineligible'); end if;
  if age_years>17 then perform private.fail('guardian_consent_not_required'); end if;
  if pe='' or pe !~ '^[^[:space:]@]+@[^[:space:]@]+\\.[^[:space:]@]+$'
     or ge='' or ge !~ '^[^[:space:]@]+@[^[:space:]@]+\\.[^[:space:]@]+$' or pe=ge
     then perform private.fail('invalid_guardian_contact'); end if;
  if char_length(btrim(coalesce(p_guardian_name,''))) not between 2 and 120
     or p_relationship not in ('parent','mother','father','legal_guardian')
     then perform private.fail('invalid_guardian_details'); end if;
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
  values(request_id,'consent_submitted','participant',jsonb_build_object('consent_version',p_consent_version,
    'privacy_notice_version',p_privacy_version,'status','guardian_consent_pending'));
  return jsonb_build_object('request_id',request_id,'expires_at',expiry,'status','guardian_consent_pending');
end $$;
