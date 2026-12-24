-- Fixes: a moderator's withdrawal could be undone by the entrant; disqualification left teams
-- ownerless in practice and entries in judging; a provider quota could exhaust email retries.

alter table public.submissions add column locked boolean not null default false;

-- While locked, an entry stays withdrawn and unchanged, whichever function writes to it.
create function private.guard_locked_entry() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.locked and new.locked and (new.status <> 'withdrawn' or new.revision <> old.revision) then
    perform private.fail('entry_locked');
  end if;
  return new;
end $$;
create trigger locked_entry before update on public.submissions
  for each row execute function private.guard_locked_entry();

create or replace function public.admin_set_submission_status(p_id uuid, p_status text, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  old_status text;
  was_locked boolean;
  ever_submitted boolean;
begin
  perform private.require_staff();
  if p_status is null or p_status not in ('submitted', 'withdrawn') then
    perform private.fail('invalid_status');
  end if;
  p_reason := private.require_reason(p_reason);
  select status, locked, submitted_at is not null into old_status, was_locked, ever_submitted
  from public.submissions where id = p_id for no key update;
  if old_status is null then perform private.fail('not_found'); end if;
  -- Moderation never submits a draft: restoring a never-submitted entry only unlocks it.
  if p_status = 'submitted' and not ever_submitted then
    if not was_locked then perform private.fail('submission_incomplete'); end if;
    update public.submissions set status = 'draft', locked = false, updated_at = now() where id = p_id;
  else
    update public.submissions set status = p_status, locked = (p_status = 'withdrawn'),
      updated_at = now() where id = p_id;
  end if;
  perform private.audit('submission.' || p_status, p_id::text,
    jsonb_build_object('reason', p_reason, 'was', old_status));
end $$;

-- Disqualification removes the person from their team (ownership passes on) and withdraws
-- their own entry. A team left empty is closed. Reinstating does not restore membership.
create or replace function public.admin_set_participant_status(p_user uuid, p_status text, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  tid uuid;
  was text;
begin
  perform private.require_staff();
  if p_status is null or p_status not in ('registered', 'disqualified') then
    perform private.fail('invalid_status');
  end if;
  p_reason := private.require_reason(p_reason);
  select status into was from public.profiles where user_id = p_user for no key update;
  -- A person who withdrew can only come back by registering again themselves.
  if was is null or (was = 'withdrawn' and p_status = 'registered') then
    perform private.fail('not_found');
  end if;
  update public.profiles set updated_at = now(), status =
    case when p_status = 'registered' and was = 'disqualified' and coalesce((
        select detail ->> 'was' from public.audit_log
        where action = 'participant.disqualified' and target = p_user::text
          and detail ->> 'was' <> 'disqualified'
        order by id desc limit 1), '') = 'withdrawn' then 'withdrawn'
    else p_status end
  where user_id = p_user;

  if p_status = 'disqualified' then
    select team_id into tid from public.team_members where user_id = p_user;
    if tid is not null then
      perform 1 from public.teams where id = tid for no key update;
      delete from public.team_members where user_id = p_user;
      if not exists (select 1 from public.team_members where team_id = tid) then
        update public.teams set disbanded_at = now() where id = tid;
        update public.team_invitations set status = 'revoked'
        where team_id = tid and status = 'pending';
        update public.submissions set status = 'withdrawn', locked = true, updated_at = now()
        where team_id = tid;
      end if;
    end if;
    update public.submissions set status = 'withdrawn', locked = true, updated_at = now()
    where owner_id = p_user;
  else
    -- Never-submitted drafts cannot be "restored", so reinstating unlocks them.
    update public.submissions set locked = false
    where owner_id = p_user and submitted_at is null;
  end if;

  perform private.audit('participant.' || p_status, p_user::text,
    jsonb_build_object('reason', p_reason, 'team', tid, 'was', was));
end $$;

-- A provider rate limit or quota is not the message's fault: give the attempt back.
create function public.defer_email(p_id bigint, p_minutes int default 30) returns void
language sql security definer set search_path = '' as $$
  update public.email_outbox set
    attempts = greatest(attempts - 1, 0),
    next_attempt_at = now() + make_interval(mins => least(greatest(p_minutes, 1), 1440)),
    last_error = 'deferred: provider limit'
  where id = p_id and sent_at is null
$$;

revoke execute on function private.guard_locked_entry() from public, anon, authenticated;
revoke execute on function public.defer_email(bigint, int) from public, anon, authenticated;
grant execute on function public.defer_email(bigint, int) to service_role;

-- Email abuse limits. A team gets one "submission received" message per person per hour.
create function private.limit_receipts() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.template = 'submission_received' and exists (select 1 from public.email_outbox
      where template = new.template and to_email = new.to_email
        and created_at > now() - interval '1 hour') then
    return null;
  end if;
  return new;
end $$;
create trigger receipt_limit before insert on public.email_outbox
  for each row execute function private.limit_receipts();
create index email_outbox_recipient on public.email_outbox (to_email, created_at);

-- One address receives at most three invitations a day, whoever sends them.
create function private.limit_invitations() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtext(new.email));
  if (select count(*) from public.team_invitations
      where email = new.email and created_at > now() - interval '24 hours') >= 3 then
    perform private.fail('rate_limited');
  end if;
  return new;
end $$;
create trigger invitation_limit before insert on public.team_invitations
  for each row execute function private.limit_invitations();

create function private.cancel_invitation_mail() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.email_outbox where dedupe_key = 'invite:' || new.id and sent_at is null;
  return new;
end $$;
create trigger invitation_revoked after update of status on public.team_invitations
  for each row when (new.status = 'revoked') execute function private.cancel_invitation_mail();

-- Names are sent to other people by email: refuse anything that reads as an address.
create or replace function private.clean_name(value text, max_len int) returns text
language plpgsql immutable set search_path = '' as $$
declare v text := regexp_replace(btrim(coalesce(value, '')), '\s+', ' ', 'g');
begin
  if char_length(v) < 2 or char_length(v) > max_len
     or v ~* '([/<>@]|www\.|[[:cntrl:]]|[[:alnum:]-]\.[[:alpha:]]{2,}|[0-9]+\.[0-9]+\.[0-9]+)' then
    perform private.fail('invalid_name');
  end if;
  return v;
end $$;

-- Invitee addresses: the team owner, the invitee and administrators only.
drop policy read_involved on public.team_invitations;
create policy read_involved on public.team_invitations for select to authenticated
  using (email = private.my_email() or private.staff_role() = 'admin'
         or exists (select 1 from public.teams t
                    where t.id = team_id and t.id = private.my_team() and t.owner_id = auth.uid()));

-- A team that loses its last member by any route (including account deletion) is closed.
create or replace function private.promote_owner() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.team_members where team_id = old.team_id) then
    update public.teams set disbanded_at = now() where id = old.team_id and disbanded_at is null;
    if found then
      update public.team_invitations set status = 'revoked'
      where team_id = old.team_id and status = 'pending';
      update public.submissions set status = 'withdrawn', updated_at = now()
      where team_id = old.team_id;
    end if;
    return old;
  end if;
  update public.teams t set owner_id = (
    select user_id from public.team_members where team_id = old.team_id
    order by joined_at, user_id limit 1)
  where t.id = old.team_id and (t.owner_id = old.user_id or t.owner_id is null)
    and t.disbanded_at is null;
  return old;
end $$;

-- Deleting an account also removes queued and past mail addressed to it.
create function private.purge_user_mail() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.email_outbox where to_email = lower(old.email);
  return old;
end $$;
create trigger purge_mail after delete on auth.users
  for each row execute function private.purge_user_mail();

revoke execute on function private.limit_receipts(), private.limit_invitations(),
  private.cancel_invitation_mail(), private.purge_user_mail() from public, anon, authenticated;
