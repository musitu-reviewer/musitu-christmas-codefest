-- Organiser actions (moderator or admin), email queue, and function permissions.

create function private.require_staff(admin_only boolean default false) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
  r text := private.staff_role();
begin
  if r is null or (admin_only and r <> 'admin') then perform private.fail('forbidden'); end if;
  return uid;
end $$;

create function private.require_reason(reason text) returns text
language plpgsql immutable set search_path = '' as $$
begin
  if char_length(btrim(coalesce(reason, ''))) < 5 then perform private.fail('reason_required'); end if;
  return left(btrim(reason), 500);
end $$;

create function public.admin_overview() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_staff();
  return jsonb_build_object(
    'registered', (select count(*) from public.profiles where status = 'registered'),
    'withdrawn', (select count(*) from public.profiles where status = 'withdrawn'),
    'disqualified', (select count(*) from public.profiles where status = 'disqualified'),
    'teams', (select count(*) from public.teams where disbanded_at is null),
    'pending_invitations', (select count(*) from public.team_invitations
        where status = 'pending' and expires_at > now()),
    'drafts', (select count(*) from public.submissions where status = 'draft'),
    'submitted', (select count(*) from public.submissions where status = 'submitted'),
    'late', (select count(*) from public.submissions where status = 'submitted' and is_late),
    'email_waiting', (select count(*) from public.email_outbox where sent_at is null and attempts < 5),
    'email_failed', (select count(*) from public.email_outbox where sent_at is null and attempts >= 5),
    'tracks', (select jsonb_agg(jsonb_build_object('name', t.name,
          'participants', (select count(*) from public.profiles p
              where p.track_id = t.id and p.status = 'registered'),
          'submitted', (select count(*) from public.submissions s
              where s.track_id = t.id and s.status = 'submitted')) order by t.id)
        from public.tracks t));
end $$;

-- Email addresses are returned to admins only.
create function public.admin_list_participants(p_search text default '', p_track text default '',
  p_status text default '', p_limit int default 50, p_offset int default 0) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  is_admin boolean;
  q text := lower(btrim(coalesce(p_search, '')));
begin
  perform private.require_staff();
  is_admin := private.staff_role() = 'admin';
  return (select coalesce(jsonb_agg(row_to_json(x)), '[]') from (
    select p.user_id, p.display_name, case when is_admin then u.email::text end as email,
      p.country, p.status, t.name as track, p.team_preference, p.kiro_interest,
      tm.name as team, p.created_at
    from public.profiles p
    join auth.users u on u.id = p.user_id
    left join public.tracks t on t.id = p.track_id
    left join public.team_members m on m.user_id = p.user_id
    left join public.teams tm on tm.id = m.team_id
    where (q = '' or position(q in lower(p.display_name)) > 0
           or (is_admin and position(q in lower(u.email::text)) > 0))
      and (coalesce(p_track, '') = '' or t.slug = p_track)
      and (coalesce(p_status, '') = '' or p.status = p_status)
    order by p.created_at desc, p.user_id
    limit least(greatest(coalesce(p_limit, 50), 1), 200) offset greatest(coalesce(p_offset, 0), 0)) x);
end $$;

create function public.admin_list_teams(p_offset int default 0) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_staff();
  return (select coalesce(jsonb_agg(row_to_json(x)), '[]') from (
    select t.id, t.code, t.name, t.disbanded_at is not null as disbanded, t.created_at,
      (select jsonb_agg(jsonb_build_object('user_id', p.user_id, 'name', p.display_name,
          'is_owner', coalesce(p.user_id = t.owner_id, false)) order by m.joined_at)
       from public.team_members m join public.profiles p using (user_id)
       where m.team_id = t.id) as members
    from public.teams t order by t.created_at desc, t.id
    limit 100 offset greatest(coalesce(p_offset, 0), 0)) x);
end $$;

create function public.admin_list_invitations(p_offset int default 0) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_staff(true);
  return (select coalesce(jsonb_agg(row_to_json(x)), '[]') from (
    select t.name as team, i.email, i.status, i.created_at, i.expires_at
    from public.team_invitations i join public.teams t on t.id = i.team_id
    order by i.created_at desc, i.id limit 100 offset greatest(coalesce(p_offset, 0), 0)) x);
end $$;

create function public.admin_list_submissions(p_offset int default 0) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_staff();
  return (select coalesce(jsonb_agg(row_to_json(x)), '[]') from (
    select s.id, coalesce(tm.name, p.display_name) as entrant, s.title, s.summary, s.problem,
      s.solution, t.name as track, s.repo_url, s.demo_url, s.video_url, s.status,
      s.is_late, s.submitted_at, s.revision
    from public.submissions s
    left join public.teams tm on tm.id = s.team_id
    left join public.profiles p on p.user_id = s.owner_id
    left join public.tracks t on t.id = s.track_id
    order by s.updated_at desc, s.id limit 100 offset greatest(coalesce(p_offset, 0), 0)) x);
end $$;

create function public.admin_set_participant_status(p_user uuid, p_status text, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_staff();
  if p_status is null or p_status not in ('registered', 'disqualified') then
    perform private.fail('invalid_status');
  end if;
  p_reason := private.require_reason(p_reason);
  -- A person who withdrew can only come back by registering again themselves.
  update public.profiles set status = p_status, updated_at = now()
  where user_id = p_user and status <> 'withdrawn';
  if not found then perform private.fail('not_found'); end if;
  perform private.audit('participant.' || p_status, p_user::text,
    jsonb_build_object('reason', p_reason));
end $$;

create function public.admin_remove_member(p_user uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare tid uuid;
begin
  perform private.require_staff();
  p_reason := private.require_reason(p_reason);
  select team_id into tid from public.team_members where user_id = p_user;
  if tid is null then perform private.fail('not_a_member'); end if;
  perform 1 from public.teams where id = tid for no key update;
  delete from public.team_members where user_id = p_user;
  if not exists (select 1 from public.team_members where team_id = tid) then
    update public.teams set disbanded_at = now() where id = tid;
    update public.team_invitations set status = 'revoked' where team_id = tid and status = 'pending';
    update public.submissions set status = 'withdrawn', updated_at = now() where team_id = tid;
  end if;
  perform private.audit('team.member_removed', p_user::text,
    jsonb_build_object('team', tid, 'reason', p_reason));
end $$;

create function public.admin_set_submission_status(p_id uuid, p_status text, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare old_status text;
begin
  perform private.require_staff();
  if p_status is null or p_status not in ('submitted', 'withdrawn') then
    perform private.fail('invalid_status');
  end if;
  p_reason := private.require_reason(p_reason);
  select status into old_status from public.submissions where id = p_id for no key update;
  if old_status is null then perform private.fail('not_found'); end if;
  -- Moderation can restore an entry that was submitted before, never submit a draft.
  if p_status = 'submitted' and not exists (select 1 from public.submissions
      where id = p_id and submitted_at is not null) then
    perform private.fail('submission_incomplete');
  end if;
  update public.submissions set status = p_status, updated_at = now() where id = p_id;
  perform private.audit('submission.' || p_status, p_id::text,
    jsonb_build_object('reason', p_reason, 'was', old_status));
end $$;

create function public.admin_publish_announcement(p_title text, p_body text, p_email boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare new_id uuid;
begin
  perform private.require_staff(true);
  if char_length(btrim(coalesce(p_title, ''))) not between 3 and 120
     or char_length(btrim(coalesce(p_body, ''))) not between 3 and 4000 then
    perform private.fail('invalid_announcement');
  end if;
  insert into public.announcements (title, body) values (btrim(p_title), btrim(p_body))
  returning id into new_id;
  if coalesce(p_email, false) then
    perform private.enqueue(lower(u.email::text), 'announcement',
        jsonb_build_object('title', btrim(p_title), 'body', btrim(p_body)),
        'announcement:' || new_id || ':' || p.user_id)
      from public.profiles p join auth.users u on u.id = p.user_id
      where p.status = 'registered';
  end if;
  perform private.audit('announcement.published', new_id::text,
    jsonb_build_object('emailed', coalesce(p_email, false)));
  return new_id;
end $$;

-- p_changes holds only the columns to change; table constraints validate the result.
create function public.admin_update_settings(p_changes jsonb, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  before public.event_settings;
  after public.event_settings;
begin
  perform private.require_staff(true);
  p_reason := private.require_reason(p_reason);
  if p_changes is null or jsonb_typeof(p_changes) <> 'object'
     or exists (select 1 from jsonb_object_keys(p_changes) k where k not in
       ('registration_opens_at', 'registration_closes_at', 'event_opens_at',
        'submissions_close_at', 'judging_ends_at', 'results_at', 'late_policy', 'late_until',
        'invitation_ttl_hours', 'terms_version')) then
    perform private.fail('invalid_setting');
  end if;
  select * into before from public.event_settings for update;
  after := jsonb_populate_record(before, p_changes);
  update public.event_settings set
    registration_opens_at = after.registration_opens_at,
    registration_closes_at = after.registration_closes_at,
    event_opens_at = after.event_opens_at,
    submissions_close_at = after.submissions_close_at,
    judging_ends_at = after.judging_ends_at, results_at = after.results_at,
    late_policy = after.late_policy, late_until = after.late_until,
    invitation_ttl_hours = after.invitation_ttl_hours, terms_version = after.terms_version
  where id;
  perform private.audit('settings.updated', 'event',
    jsonb_build_object('reason', p_reason, 'changes', p_changes, 'before', to_jsonb(before)));
end $$;

create function public.admin_export(p_kind text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare result jsonb;
begin
  perform private.require_staff(true);
  if p_kind = 'participants' then
    select coalesce(jsonb_agg(row_to_json(x)), '[]') into result from (
      select p.display_name, u.email::text as email, p.country, p.status, t.name as track,
        p.kiro_interest, tm.name as team, p.created_at
      from public.profiles p join auth.users u on u.id = p.user_id
      left join public.tracks t on t.id = p.track_id
      left join public.team_members m on m.user_id = p.user_id
      left join public.teams tm on tm.id = m.team_id order by p.created_at, p.user_id) x;
  elsif p_kind = 'submissions' then
    select coalesce(jsonb_agg(row_to_json(x)), '[]') into result from (
      select coalesce(tm.name, p.display_name) as entrant, s.title, t.name as track, s.summary,
        s.problem, s.solution, s.repo_url, s.demo_url, s.video_url, s.status, s.is_late,
        s.submitted_at, s.revision
      from public.submissions s
      left join public.teams tm on tm.id = s.team_id
      left join public.profiles p on p.user_id = s.owner_id
      left join public.tracks t on t.id = s.track_id order by s.submitted_at, s.id) x;
  else
    perform private.fail('invalid_export');
  end if;
  perform private.audit('data.exported', p_kind,
    jsonb_build_object('rows', jsonb_array_length(result)));
  return result;
end $$;

-- Email queue: called by the dispatcher with the service role only.
create function public.claim_emails(p_limit int default 20)
returns setof public.email_outbox language sql security definer set search_path = '' as $$
  update public.email_outbox o set attempts = o.attempts + 1,
    next_attempt_at = now() + make_interval(mins => (5 * power(2, o.attempts))::int)
  where o.id in (select id from public.email_outbox
    where sent_at is null and attempts < 5 and next_attempt_at <= now()
    order by (template = 'announcement'), id
    for update skip locked limit least(greatest(p_limit, 1), 100))
  returning o.*
$$;

create function public.finish_email(p_id bigint, p_ok boolean, p_error text default null)
returns void language sql security definer set search_path = '' as $$
  update public.email_outbox set
    sent_at = case when p_ok then now() end,
    last_error = case when p_ok then null else left(p_error, 300) end
  where id = p_id and sent_at is null
$$;

-- Queues one reminder per person in the final 24 hours, for those not yet submitted.
create function public.enqueue_deadline_reminders() returns int
language plpgsql security definer set search_path = '' as $$
declare
  deadline timestamptz := (private.settings()).submissions_close_at;
  n int;
begin
  if now() < deadline - interval '24 hours' or now() >= deadline then return 0; end if;
  insert into public.email_outbox (to_email, template, payload, dedupe_key)
  select lower(u.email::text), 'deadline_reminder', jsonb_build_object('deadline', deadline),
    'reminder:' || p.user_id || ':' || extract(epoch from deadline)::bigint
  from public.profiles p
  join auth.users u on u.id = p.user_id and u.email_confirmed_at is not null
  left join public.team_members m on m.user_id = p.user_id
  where p.status = 'registered' and not exists (select 1 from public.submissions s
    where s.status = 'submitted' and (s.owner_id = p.user_id or s.team_id = m.team_id))
  on conflict (dedupe_key) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

-- Nothing is executable unless granted here.
revoke execute on all functions in schema public from public, anon, authenticated;
revoke execute on all functions in schema private from public, anon, authenticated;

grant execute on function private.staff_role(), private.my_team(), private.my_email()
  to authenticated;

grant execute on function
  public.register(text, text, text, text, boolean, text),
  public.update_profile(text, text, text, text, boolean),
  public.create_team(text), public.invite_member(text),
  public.respond_invitation(uuid, boolean), public.revoke_invitation(uuid),
  public.leave_team(), public.remove_member(uuid), public.transfer_ownership(uuid),
  public.withdraw_registration(),
  public.save_submission(text, text, text, text, text, text, text, text, boolean, int),
  public.withdraw_submission(), public.get_my_dashboard(),
  public.admin_overview(), public.admin_list_participants(text, text, text, int, int),
  public.admin_list_teams(int), public.admin_list_invitations(int),
  public.admin_list_submissions(int),
  public.admin_set_participant_status(uuid, text, text), public.admin_remove_member(uuid, text),
  public.admin_set_submission_status(uuid, text, text),
  public.admin_publish_announcement(text, text, boolean),
  public.admin_update_settings(jsonb, text), public.admin_export(text)
  to authenticated;

grant execute on function public.claim_emails(int), public.finish_email(bigint, boolean, text),
  public.enqueue_deadline_reminders() to service_role;
