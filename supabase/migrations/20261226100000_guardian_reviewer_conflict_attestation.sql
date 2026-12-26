-- Require an explicit reviewer conflict-of-interest attestation for every decision.
drop function if exists public.guardian_consent_review(uuid,text,text,text,uuid);
drop function if exists private.guardian_consent_review(uuid,text,text,text,uuid);

create function private.guardian_consent_review(
  p_consent_id uuid,p_decision text,p_method text,p_notes text,p_reviewer_id uuid,
  p_conflict_free_attestation boolean
) returns void language plpgsql security definer set search_path='' as $$
declare c private.guardian_consents;
begin
  if p_decision not in ('verified','rejected')
    or p_method not in ('guardian_callback','independent_channel','guardian_visible_meeting','trusted_institutional_reference')
    or p_reviewer_id is null or char_length(btrim(coalesce(p_notes,'')))<12 or char_length(p_notes)>1000
    then perform private.fail('invalid_guardian_review'); end if;
  if p_conflict_free_attestation is distinct from true
    then perform private.fail('reviewer_conflict_attestation_required'); end if;
  if not exists(select 1 from auth.users where id=p_reviewer_id)
    then perform private.fail('reviewer_not_found'); end if;
  select * into c from private.guardian_consents where id=p_consent_id for update;
  if not found or c.status<>'guardian_verification_required' or c.guardian_contact_verified_at is null
    then perform private.fail('guardian_verification_required'); end if;
  if exists(select 1 from auth.users where id=p_reviewer_id
    and lower(email::text) in (c.guardian_email,c.participant_email))
    then perform private.fail('reviewer_conflict_of_interest'); end if;
  if p_decision='verified' then
    update private.guardian_consents set status='guardian_consent_verified',verified_at=now(),
      reviewed_by=p_reviewer_id,verification_method=p_method,review_notes=btrim(p_notes),updated_at=now()
    where id=p_consent_id;
    insert into private.guardian_consent_events(consent_id,event_type,actor_type,actor_user_id,metadata)
      values(p_consent_id,'review_verified','reviewer',p_reviewer_id,
        jsonb_build_object('method',p_method,'status','guardian_consent_verified',
          'conflict_free_attestation',true));
  else
    update private.guardian_consents set status='guardian_consent_rejected',rejected_at=now(),
      reviewed_by=p_reviewer_id,verification_method=p_method,review_notes=btrim(p_notes),updated_at=now()
    where id=p_consent_id;
    insert into private.guardian_consent_events(consent_id,event_type,actor_type,actor_user_id,metadata)
      values(p_consent_id,'review_rejected','reviewer',p_reviewer_id,
        jsonb_build_object('method',p_method,'status','guardian_consent_rejected',
          'conflict_free_attestation',true));
  end if;
end $$;

create function public.guardian_consent_review(
  p_consent_id uuid,p_decision text,p_method text,p_notes text,p_reviewer_id uuid,
  p_conflict_free_attestation boolean
) returns void language sql security definer set search_path='' as $$
  select private.guardian_consent_review(p_consent_id,p_decision,p_method,p_notes,p_reviewer_id,
    p_conflict_free_attestation);
$$;

revoke execute on function private.guardian_consent_review(uuid,text,text,text,uuid,boolean)
  from public,anon,authenticated,service_role;
grant execute on function private.guardian_consent_review(uuid,text,text,text,uuid,boolean)
  to postgres,service_role;
revoke execute on function public.guardian_consent_review(uuid,text,text,text,uuid,boolean)
  from public,anon,authenticated,service_role;
grant execute on function public.guardian_consent_review(uuid,text,text,text,uuid,boolean)
  to service_role;

comment on function public.guardian_consent_review(uuid,text,text,text,uuid,boolean) is
  'Server-only guardian review. Requires reviewer attestation that they have no personal, family, financial or other conflict; the attestation is recorded in the restricted audit event. This is a declaration, not automated proof of relationships.';
