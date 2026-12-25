-- Recover safely from expired guardian links and failed email delivery.
-- This migration is environment-neutral; do not combine it with the staging-only request gate.

alter table private.guardian_consents
  add column expired_at timestamptz,
  add column delivery_failed_at timestamptz;

alter table private.guardian_consents
  drop constraint guardian_consents_status_check,
  add constraint guardian_consents_status_check check (
    status in (
      'guardian_consent_pending',
      'guardian_verification_required',
      'guardian_consent_verified',
      'guardian_consent_rejected',
      'guardian_consent_withdrawn',
      'guardian_consent_expired',
      'guardian_consent_delivery_failed'
    )
  ),
  add constraint guardian_consents_expired_at_check
    check (status <> 'guardian_consent_expired' or expired_at is not null),
  add constraint guardian_consents_delivery_failed_at_check
    check (status <> 'guardian_consent_delivery_failed' or delivery_failed_at is not null);

alter table private.guardian_consent_events
  drop constraint guardian_consent_events_event_type_check,
  add constraint guardian_consent_events_event_type_check check (
    event_type in (
      'consent_submitted',
      'contact_verified',
      'review_verified',
      'review_rejected',
      'consent_withdrawn',
      'publicity_updated',
      'consent_expired',
      'email_delivery_failed'
    )
  );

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
  expired_id uuid;
  expiry timestamptz:=now()+interval '24 hours';
  guardian_requests_open boolean:=false;
begin
  select * into settings from public.event_settings where id=true;
  if not found then perform private.fail('registration_closed'); end if;
  guardian_requests_open:=coalesce((to_jsonb(settings)->>'guardian_consent_requests_open')::boolean,false);
  if not ((settings.registration_open and now()>=settings.registration_opens_at and now()<=settings.registration_closes_at)
      or guardian_requests_open) then perform private.fail('registration_closed'); end if;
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
  if p_consent_version is distinct from settings.guardian_consent_version
     or p_privacy_version is distinct from settings.children_privacy_notice_version
     then perform private.fail('consent_documents_outdated'); end if;
  if p_token is null or char_length(p_token)<48 or char_length(p_token)>256
     then perform private.fail('invalid_verification_token'); end if;
  if private.guardian_rate_limit_hit(p_rate_limit_key)
     then return jsonb_build_object('rate_limited',true); end if;

  -- A contact link that was never consumed and has expired must not strand a participant.
  for expired_id in
    update private.guardian_consents c
       set status='guardian_consent_expired',expired_at=now(),updated_at=now()
     where c.participant_email=pe
       and c.status='guardian_consent_pending'
       and exists (
         select 1 from private.guardian_consent_tokens t
          where t.consent_id=c.id and t.purpose='contact'
            and t.consumed_at is null and t.expires_at<=now()
       )
     returning c.id
  loop
    update private.guardian_consent_tokens
       set consumed_at=coalesce(consumed_at,now())
     where consent_id=expired_id and consumed_at is null;
    insert into private.guardian_consent_events(consent_id,event_type,actor_type,metadata)
    values(expired_id,'consent_expired','system',jsonb_build_object('reason','contact_token_expired'));
  end loop;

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

create or replace function private.guardian_consent_delivery_failed(p_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare current_status text;
begin
  select status into current_status
    from private.guardian_consents
   where id=p_id
   for update;
  if not found then perform private.fail('guardian_request_not_found'); end if;

  if current_status='guardian_consent_pending' then
    update private.guardian_consent_tokens
       set consumed_at=coalesce(consumed_at,now())
     where consent_id=p_id and consumed_at is null;
    update private.guardian_consents
       set status='guardian_consent_delivery_failed',
           delivery_failed_at=now(),
           updated_at=now()
     where id=p_id and status='guardian_consent_pending';
    insert into private.guardian_consent_events(consent_id,event_type,actor_type,metadata)
    values(p_id,'email_delivery_failed','system',jsonb_build_object('reason','provider_delivery_error'));
    current_status:='guardian_consent_delivery_failed';
  end if;

  return jsonb_build_object('status',current_status);
end $$;

revoke all on function private.guardian_consent_delivery_failed(uuid) from public,anon,authenticated,service_role;
grant execute on function private.guardian_consent_delivery_failed(uuid) to postgres;

create or replace function public.guardian_consent_delivery_failed(p_id uuid)
returns jsonb language sql security definer set search_path='' as $$
  select private.guardian_consent_delivery_failed(p_id)
$$;
revoke all on function public.guardian_consent_delivery_failed(uuid) from public,anon,authenticated,service_role;
grant execute on function public.guardian_consent_delivery_failed(uuid) to service_role;
