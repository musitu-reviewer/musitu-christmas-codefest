-- Participant actions. Errors are raised as short codes that the web app translates.
-- Lock order everywhere: the caller's profile, then the team. This prevents deadlocks.

create function private.fail(code text) returns void
language plpgsql as $$ begin raise exception '%', code using errcode = 'P0001'; end $$;

create function private.settings() returns public.event_settings
language sql stable security definer set search_path = '' as
$$ select * from public.event_settings $$;

create function private.require_user() returns uuid
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then perform private.fail('not_signed_in'); end if;
  if private.my_email() is null then perform private.fail('email_not_verified'); end if;
  return auth.uid();
end $$;

create function private.require_participant() returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_user();
begin
  perform 1 from public.profiles where user_id = uid and status = 'registered' for no key update;
  if not found then perform private.fail('not_registered'); end if;
  return uid;
end $$;

create function private.require_teams_open() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if now() > (private.settings()).submissions_close_at then
    perform private.fail('teams_locked');
  end if;
end $$;

-- Names appear in emails to other people, so links and markup are refused.
create function private.clean_name(value text, max_len int) returns text
language plpgsql immutable set search_path = '' as $$
declare v text := regexp_replace(btrim(coalesce(value, '')), '\s+', ' ', 'g');
begin
  if char_length(v) < 2 or char_length(v) > max_len
     or v ~* '(://|www\.|[<>]|[[:cntrl:]]|[a-z0-9]\.(com|net|org|io|xyz|ru|ly)\y)' then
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

create function private.enqueue(p_to text, p_template text, p_payload jsonb, p_key text) returns void
language sql security definer set search_path = '' as $$
  insert into public.email_outbox (to_email, template, payload, dedupe_key)
  values (p_to, p_template, p_payload, p_key) on conflict (dedupe_key) do nothing
$$;

create function private.audit(p_action text, p_target text, p_detail jsonb default '{}') returns void
language sql security definer set search_path = '' as $$
  insert into public.audit_log (actor, action, target, detail)
  values (auth.uid(), p_action, p_target, p_detail)
$$;

-- Defence in depth: the size limit holds whatever code path inserts a member.
create function private.enforce_team_size() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.teams where id = new.team_id for no key update;
  if (select count(*) from public.team_members where team_id = new.team_id) >= 4 then
    perform private.fail('team_full');
  end if;
  return new;
end $$;
create trigger team_size before insert or update of team_id on public.team_members
  for each row execute function private.enforce_team_size();

-- If an owner's account is deleted, the longest-serving member takes over.
create function private.promote_owner() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.teams t set owner_id = (
    select user_id from public.team_members where team_id = old.team_id
    order by joined_at, user_id limit 1)
  where t.id = old.team_id and (t.owner_id = old.user_id or t.owner_id is null)
    and t.disbanded_at is null;
  return old;
end $$;
create trigger owner_left after delete on public.team_members
  for each row execute function private.promote_owner();

create function public.register(p_display_name text, p_country text, p_team_preference text,
  p_track text, p_kiro boolean, p_terms_version text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
  s public.event_settings := private.settings();
  current_status text;
begin
  select status into current_status from public.profiles where user_id = uid for no key update;
  if current_status = 'registered' then perform private.fail('already_registered'); end if;
  if current_status = 'disqualified' then perform private.fail('not_allowed'); end if;
  if now() < s.registration_opens_at or now() > s.registration_closes_at then
    perform private.fail('registration_closed');
  end if;
  if p_terms_version is distinct from s.terms_version then perform private.fail('terms_outdated'); end if;
  if coalesce(p_team_preference, '') not in ('solo', 'form', 'join', 'undecided') then
    perform private.fail('invalid_team_preference');
  end if;
  if char_length(coalesce(p_country, '')) > 60 then perform private.fail('invalid_country'); end if;

  insert into public.profiles (user_id, display_name, country, team_preference, track_id,
    kiro_interest, terms_version)
  values (uid, private.clean_name(p_display_name, 60), nullif(btrim(p_country), ''),
    p_team_preference, private.track_id(p_track), coalesce(p_kiro, false), p_terms_version)
  on conflict (user_id) do update set
    display_name = excluded.display_name, country = excluded.country,
    team_preference = excluded.team_preference, track_id = excluded.track_id,
    kiro_interest = excluded.kiro_interest, terms_version = excluded.terms_version,
    terms_accepted_at = now(), status = 'registered', updated_at = now();

  perform private.enqueue(private.my_email(), 'registration_confirmed', '{}',
    'registration:' || uid);
end $$;

create function public.update_profile(p_display_name text, p_country text, p_team_preference text,
  p_track text, p_kiro boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_participant();
begin
  if coalesce(p_team_preference, '') not in ('solo', 'form', 'join', 'undecided') then
    perform private.fail('invalid_team_preference');
  end if;
  if char_length(coalesce(p_country, '')) > 60 then perform private.fail('invalid_country'); end if;
  update public.profiles set
    display_name = private.clean_name(p_display_name, 60),
    country = nullif(btrim(p_country), ''),
    team_preference = p_team_preference,
    -- The track preference is fixed once submissions close.
    track_id = case when now() <= (private.settings()).submissions_close_at
                    then private.track_id(p_track) else track_id end,
    kiro_interest = coalesce(p_kiro, false),
    updated_at = now()
  where user_id = uid;
end $$;

create function public.create_team(p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_participant();
  new_id uuid;
begin
  perform private.require_teams_open();
  if private.my_team() is not null then perform private.fail('already_in_team'); end if;
  if exists (select 1 from public.submissions where owner_id = uid and status <> 'withdrawn') then
    perform private.fail('withdraw_solo_entry_first');
  end if;
  begin
    insert into public.teams (code, name, owner_id)
    values ('CF-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
      private.clean_name(p_name, 40), uid)
    returning id into new_id;
  exception when unique_violation then
    perform private.fail('team_name_taken');
  end;
  insert into public.team_members (team_id, user_id) values (new_id, uid);
  return new_id;
end $$;

-- Locks and returns the caller's team, requiring the caller to own it.
create function private.owned_team(uid uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare t uuid;
begin
  select id into t from public.teams
  where id = private.my_team() and owner_id = uid and disbanded_at is null
  for no key update;
  if t is null then perform private.fail('not_team_owner'); end if;
  return t;
end $$;

create function public.invite_member(p_email text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_participant();
  tid uuid;
  addr text := lower(btrim(coalesce(p_email, '')));
  inv public.team_invitations;
begin
  perform private.require_teams_open();
  tid := private.owned_team(uid);
  if char_length(addr) > 254 or addr !~ '^[^[:space:]@<>",;]+@[^[:space:]@<>",;]+\.[a-z]{2,}$' then
    perform private.fail('invalid_email');
  end if;
  if addr = private.my_email() then perform private.fail('cannot_invite_self'); end if;
  if exists (select 1 from public.team_members m join auth.users u on u.id = m.user_id
             where m.team_id = tid and lower(u.email::text) = addr) then
    perform private.fail('already_member');
  end if;
  if (select count(*) from public.team_members where team_id = tid) >= 4 then
    perform private.fail('team_full');
  end if;
  update public.team_invitations set status = 'expired'
  where team_id = tid and status = 'pending' and expires_at <= now();
  if exists (select 1 from public.team_invitations
             where team_id = tid and email = addr and status = 'pending') then
    perform private.fail('already_invited');
  end if;
  if (select count(*) from public.team_invitations
      where invited_by = uid and created_at > now() - interval '24 hours') >= 10 then
    perform private.fail('rate_limited');
  end if;
  insert into public.team_invitations (team_id, email, invited_by, expires_at)
  values (tid, addr, uid, now() + make_interval(hours => (private.settings()).invitation_ttl_hours))
  returning * into inv;
  perform private.enqueue(addr, 'team_invitation',
    jsonb_build_object('team', (select name from public.teams where id = tid),
      'expires_at', inv.expires_at),
    'invite:' || inv.id);
  return inv.id;
end $$;

-- Returns 'accepted', 'rejected' or 'expired'. Expiry is returned, not raised,
-- so that the status change is kept.
create function public.respond_invitation(p_id uuid, p_accept boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
  inv public.team_invitations;
  t public.teams;
begin
  perform 1 from public.profiles where user_id = uid for no key update;
  select * into inv from public.team_invitations where id = p_id and email = private.my_email();
  if not found then perform private.fail('invitation_not_found'); end if;
  select * into t from public.teams where id = inv.team_id for no key update;
  select * into inv from public.team_invitations where id = p_id for no key update;
  if inv.status <> 'pending' or t.disbanded_at is not null then
    perform private.fail('invitation_not_pending');
  end if;
  if inv.expires_at <= now() then
    update public.team_invitations set status = 'expired' where id = p_id;
    return 'expired';
  end if;
  if not coalesce(p_accept, false) then
    update public.team_invitations set status = 'rejected', responded_at = now() where id = p_id;
    return 'rejected';
  end if;

  perform private.require_participant();
  perform private.require_teams_open();
  if private.my_team() is not null then perform private.fail('already_in_team'); end if;
  if exists (select 1 from public.submissions where owner_id = uid and status <> 'withdrawn') then
    perform private.fail('withdraw_solo_entry_first');
  end if;
  insert into public.team_members (team_id, user_id) values (t.id, uid);
  update public.team_invitations set status = 'accepted', responded_at = now() where id = p_id;
  perform private.enqueue(lower(u.email::text), 'invitation_accepted',
      jsonb_build_object('team', t.name,
        'member', (select display_name from public.profiles where user_id = uid)),
      'accepted:' || p_id)
    from auth.users u where u.id = t.owner_id;
  return 'accepted';
end $$;

create function public.revoke_invitation(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_participant();
  tid uuid := private.owned_team(uid);
begin
  update public.team_invitations set status = 'revoked', responded_at = now()
  where id = p_id and team_id = tid and status = 'pending';
  if not found then perform private.fail('invitation_not_found'); end if;
end $$;

create function private.leave(uid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare t public.teams;
begin
  select * into t from public.teams
  where id = (select team_id from public.team_members where user_id = uid) for no key update;
  if not found then return; end if;
  if t.owner_id = uid then
    if (select count(*) from public.team_members where team_id = t.id) > 1 then
      perform private.fail('transfer_ownership_first');
    end if;
    -- The last member is leaving: close the team and its entry.
    update public.teams set disbanded_at = now() where id = t.id;
    update public.team_invitations set status = 'revoked'
    where team_id = t.id and status = 'pending';
    update public.submissions set status = 'withdrawn', updated_at = now() where team_id = t.id;
  end if;
  delete from public.team_members where user_id = uid;
end $$;

create function public.leave_team() returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_participant();
begin
  perform private.require_teams_open();
  perform private.leave(uid);
end $$;

create function public.remove_member(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_participant();
  tid uuid;
begin
  perform private.require_teams_open();
  tid := private.owned_team(uid);
  if p_user = uid then perform private.fail('use_leave_team'); end if;
  delete from public.team_members where team_id = tid and user_id = p_user;
  if not found then perform private.fail('not_a_member'); end if;
end $$;

create function public.transfer_ownership(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_participant();
  tid uuid := private.owned_team(uid);
begin
  if not exists (select 1 from public.team_members m join public.profiles p using (user_id)
                 where m.team_id = tid and m.user_id = p_user and p.status = 'registered') then
    perform private.fail('not_a_member');
  end if;
  update public.teams set owner_id = p_user where id = tid;
end $$;

-- Withdrawal is always available, including after the deadline.
create function public.withdraw_registration() returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_participant();
begin
  perform private.leave(uid);
  update public.submissions set status = 'withdrawn', updated_at = now() where owner_id = uid;
  update public.team_invitations set status = 'rejected', responded_at = now()
  where email = private.my_email() and status = 'pending';
  update public.profiles set status = 'withdrawn', updated_at = now() where user_id = uid;
  perform private.audit('registration.withdrawn', uid::text);
end $$;

create function private.valid_url(value text) returns boolean
language sql immutable set search_path = '' as $$
  select char_length(value) <= 500
     and value ~* '^https://([a-z0-9-]+\.)+[a-z]{2,}(:[0-9]{1,5})?([/?#][^[:space:]<>"]*)?$'
$$;

-- Creates or updates the caller's entry (their team's if they are in one).
-- p_revision is the revision the caller last saw (0 for a new entry), so that
-- teammates cannot silently overwrite one another. Returns the new revision.
create function public.save_submission(p_title text, p_summary text, p_problem text,
  p_solution text, p_track text, p_repo_url text, p_demo_url text, p_video_url text,
  p_submit boolean, p_revision int) returns int
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_participant();
  s public.event_settings := private.settings();
  tid uuid;
  e public.submissions;
  late boolean := false;
  final boolean;
  track smallint := private.track_id(p_track);
begin
  if now() < s.event_opens_at then perform private.fail('submissions_not_open'); end if;
  if now() > s.submissions_close_at then
    if s.late_policy = 'accept_flagged' and now() <= s.late_until then late := true;
    else perform private.fail('deadline_passed');
    end if;
  end if;

  select id into tid from public.teams where id = private.my_team() for no key update;
  -- Re-read: the caller may have been removed while waiting for the lock.
  if tid is distinct from private.my_team() then perform private.fail('stale_revision'); end if;
  select * into e from public.submissions
  where (tid is not null and team_id = tid) or (tid is null and owner_id = uid)
  for no key update;

  if coalesce(e.revision, 0) is distinct from coalesce(p_revision, 0) then
    perform private.fail('stale_revision');
  end if;
  if (select count(*) from public.submission_revisions
      where submission_id = e.id and saved_at > now() - interval '1 hour') >= 60 then
    perform private.fail('rate_limited');
  end if;

  p_title := btrim(coalesce(p_title, ''));
  p_summary := btrim(coalesce(p_summary, ''));
  p_problem := btrim(coalesce(p_problem, ''));
  p_solution := btrim(coalesce(p_solution, ''));
  p_repo_url := btrim(coalesce(p_repo_url, ''));
  p_demo_url := btrim(coalesce(p_demo_url, ''));
  p_video_url := btrim(coalesce(p_video_url, ''));

  if char_length(p_title) > 100 or char_length(p_summary) > 500
     or char_length(p_problem) > 2000 or char_length(p_solution) > 5000 then
    perform private.fail('field_too_long');
  end if;
  if (p_repo_url <> '' and not private.valid_url(p_repo_url))
     or (p_demo_url <> '' and not private.valid_url(p_demo_url))
     or (p_video_url <> '' and not private.valid_url(p_video_url)) then
    perform private.fail('invalid_url');
  end if;

  -- A submitted entry stays complete through every later edit.
  final := coalesce(p_submit, false) or coalesce(e.status = 'submitted', false);
  if final and (char_length(p_title) < 3 or char_length(p_summary) < 20
     or char_length(p_problem) < 20 or char_length(p_solution) < 20 or track is null
     or p_repo_url = '' or p_demo_url = '') then
    perform private.fail('submission_incomplete');
  end if;

  if e.id is null then
    insert into public.submissions (owner_id, team_id)
    values (case when tid is null then uid end, tid) returning * into e;
  end if;

  update public.submissions set
    title = p_title, summary = p_summary, problem = p_problem, solution = p_solution,
    track_id = track, repo_url = p_repo_url, demo_url = p_demo_url, video_url = p_video_url,
    status = case when final then 'submitted' else 'draft' end,
    submitted_at = case when final then now() end,
    is_late = final and late,
    revision = e.revision + 1,
    updated_at = now()
  where id = e.id returning * into e;

  insert into public.submission_revisions (submission_id, revision, snapshot, saved_by)
  values (e.id, e.revision, to_jsonb(e), uid);

  if coalesce(p_submit, false) then
    perform private.enqueue(lower(u.email::text), 'submission_received',
        jsonb_build_object('title', e.title, 'revision', e.revision, 'late', e.is_late),
        'submission:' || e.id || ':' || e.revision || ':' || u.id)
      from auth.users u
      where u.id = uid or u.id in (select user_id from public.team_members where team_id = tid);
  end if;
  return e.revision;
end $$;

create function public.withdraw_submission() returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_participant();
  tid uuid;
begin
  if now() > (private.settings()).submissions_close_at then perform private.fail('deadline_passed'); end if;
  select id into tid from public.teams where id = private.my_team() for no key update;
  update public.submissions set status = 'withdrawn', updated_at = now()
  where (tid is not null and team_id = tid) or (tid is null and owner_id = uid);
  if not found then perform private.fail('no_submission'); end if;
end $$;

-- Everything the dashboard needs, scoped to the caller.
create function public.get_my_dashboard() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
  tid uuid := private.my_team();
  me text := private.my_email();
begin
  return jsonb_build_object(
    'email', me,
    'role', private.staff_role(),
    'profile', (select to_jsonb(p) || jsonb_build_object('track', t.slug)
                from public.profiles p left join public.tracks t on t.id = p.track_id
                where p.user_id = uid),
    'settings', to_jsonb(private.settings()),
    'team', (select jsonb_build_object('id', t.id, 'code', t.code, 'name', t.name,
        'is_owner', coalesce(t.owner_id = uid, false),
        'members', (select jsonb_agg(jsonb_build_object('user_id', p.user_id,
              'name', p.display_name, 'is_owner', coalesce(p.user_id = t.owner_id, false),
              'is_you', p.user_id = uid) order by m.joined_at)
            from public.team_members m join public.profiles p using (user_id)
            where m.team_id = t.id),
        'invitations', case when t.owner_id = uid then
            (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'email', i.email,
                'expires_at', i.expires_at) order by i.created_at), '[]')
             from public.team_invitations i
             where i.team_id = t.id and i.status = 'pending' and i.expires_at > now())
          else '[]'::jsonb end)
      from public.teams t where t.id = tid),
    'invitations', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'team', t.name,
          'expires_at', i.expires_at) order by i.created_at), '[]')
        from public.team_invitations i join public.teams t on t.id = i.team_id
        where i.email = me and i.status = 'pending' and i.expires_at > now()),
    'submission', (select to_jsonb(s) || jsonb_build_object('track', t.slug)
        from public.submissions s left join public.tracks t on t.id = s.track_id
        where (tid is not null and s.team_id = tid) or (tid is null and s.owner_id = uid)),
    'announcements', (select coalesce(jsonb_agg(to_jsonb(a) order by a.published_at desc), '[]')
        from (select * from public.announcements where published_at <= now()
              order by published_at desc limit 20) a)
  );
end $$;
