-- MUSITU Christmas Codefest: tables and row level security.
-- Clients may only read. Every write goes through the functions in 0002 and 0003.

create schema if not exists private;

create table public.event_settings (
  id boolean primary key default true check (id),
  registration_opens_at timestamptz not null,
  registration_closes_at timestamptz not null,
  event_opens_at timestamptz not null,
  submissions_close_at timestamptz not null,
  judging_ends_at timestamptz not null,
  results_at timestamptz not null,
  late_policy text not null default 'reject' check (late_policy in ('reject', 'accept_flagged')),
  late_until timestamptz,
  invitation_ttl_hours int not null default 72 check (invitation_ttl_hours between 1 and 336),
  terms_version text not null,
  check (registration_opens_at < registration_closes_at),
  check (event_opens_at < submissions_close_at),
  check (submissions_close_at <= judging_ends_at),
  check (judging_ends_at <= results_at),
  check (late_policy = 'reject' or (late_until is not null and late_until > submissions_close_at))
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

-- Assigned only by a database owner (docs/OPERATIONS.md). No client path writes here.
create table public.user_roles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role text not null check (role in ('admin', 'moderator'))
);

create table public.teams (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null check (char_length(name) between 2 and 40),
  owner_id uuid references public.profiles (user_id) on delete set null,
  created_at timestamptz not null default now(),
  disbanded_at timestamptz
);
create unique index teams_live_name on public.teams (lower(name)) where disbanded_at is null;

create table public.team_members (
  team_id uuid not null references public.teams (id) on delete cascade,
  user_id uuid not null unique references public.profiles (user_id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (team_id, user_id)
);

create table public.team_invitations (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  email text not null check (email = lower(email) and char_length(email) <= 254),
  invited_by uuid references public.profiles (user_id) on delete set null,
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'rejected', 'revoked', 'expired')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  responded_at timestamptz
);
create unique index invitations_one_pending on public.team_invitations (team_id, email)
  where status = 'pending';
create index invitations_email on public.team_invitations (email);
create index invitations_inviter on public.team_invitations (invited_by, created_at);

create table public.submissions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references public.profiles (user_id) on delete cascade,
  team_id uuid references public.teams (id) on delete cascade,
  title text not null default '',
  summary text not null default '',
  problem text not null default '',
  solution text not null default '',
  track_id smallint references public.tracks (id),
  repo_url text not null default '',
  demo_url text not null default '',
  video_url text not null default '',
  status text not null default 'draft' check (status in ('draft', 'submitted', 'withdrawn')),
  submitted_at timestamptz,
  is_late boolean not null default false,
  revision int not null default 0,
  updated_at timestamptz not null default now(),
  check ((owner_id is null) <> (team_id is null))
);
create unique index submissions_one_per_team on public.submissions (team_id) where team_id is not null;
create unique index submissions_one_per_solo on public.submissions (owner_id) where owner_id is not null;

create table public.submission_revisions (
  submission_id uuid not null references public.submissions (id) on delete cascade,
  revision int not null,
  snapshot jsonb not null,
  saved_by uuid,
  saved_at timestamptz not null default now(),
  primary key (submission_id, revision)
);

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 3 and 120),
  body text not null check (char_length(body) between 3 and 4000),
  published_at timestamptz not null default now()
);

create table public.audit_log (
  id bigint generated always as identity primary key,
  actor uuid,
  action text not null,
  target text,
  detail jsonb not null default '{}',
  at timestamptz not null default now()
);

create table public.email_outbox (
  id bigint generated always as identity primary key,
  to_email text not null,
  template text not null,
  payload jsonb not null default '{}',
  dedupe_key text not null unique,
  created_at timestamptz not null default now(),
  next_attempt_at timestamptz not null default now(),
  attempts int not null default 0,
  sent_at timestamptz,
  last_error text
);
create index email_outbox_due on public.email_outbox (next_attempt_at) where sent_at is null;

-- Helpers. Security definer so that policies do not recurse into one another.
create function private.staff_role() returns text
language sql stable security definer set search_path = '' as
$$ select role from public.user_roles where user_id = auth.uid() $$;

create function private.my_team() returns uuid
language sql stable security definer set search_path = '' as
$$ select team_id from public.team_members where user_id = auth.uid() $$;

create function private.my_email() returns text
language sql stable security definer set search_path = '' as
$$ select lower(email::text) from auth.users
   where id = auth.uid() and email_confirmed_at is not null $$;

-- Supabase grants broad default privileges in "public": take them all back first.
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant usage on schema private to authenticated;

grant select on public.event_settings, public.tracks, public.announcements to anon, authenticated;
grant select on public.profiles, public.user_roles, public.teams, public.team_members,
  public.team_invitations, public.submissions, public.submission_revisions, public.audit_log
  to authenticated;

alter table public.event_settings enable row level security;
alter table public.tracks enable row level security;
alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.teams enable row level security;
alter table public.team_members enable row level security;
alter table public.team_invitations enable row level security;
alter table public.submissions enable row level security;
alter table public.submission_revisions enable row level security;
alter table public.announcements enable row level security;
alter table public.audit_log enable row level security;
alter table public.email_outbox enable row level security;

create policy read_all on public.event_settings for select using (true);
create policy read_all on public.tracks for select using (true);
create policy read_published on public.announcements for select using (published_at <= now());
create policy read_own on public.profiles for select to authenticated
  using (user_id = auth.uid() or private.staff_role() is not null);
create policy read_own on public.user_roles for select to authenticated
  using (user_id = auth.uid());
create policy read_member on public.teams for select to authenticated
  using (id = private.my_team() or private.staff_role() is not null);
create policy read_member on public.team_members for select to authenticated
  using (team_id = private.my_team() or private.staff_role() is not null);
-- Invitee emails are visible to the team, the invitee and admins (not moderators).
create policy read_involved on public.team_invitations for select to authenticated
  using (team_id = private.my_team() or email = private.my_email()
         or private.staff_role() = 'admin');
create policy read_entry on public.submissions for select to authenticated
  using (owner_id = auth.uid() or team_id = private.my_team() or private.staff_role() is not null);
create policy read_entry on public.submission_revisions for select to authenticated
  using (exists (select 1 from public.submissions s where s.id = submission_id));
create policy read_admin on public.audit_log for select to authenticated
  using (private.staff_role() = 'admin');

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
