import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { as, sql, q, fails, newUser, participant, team, join, save, invite, window, registerSql } from './helpers.mjs';

before(() => window('building'));

test('clients have no direct write access to any table', () => {
  assert.equal(sql(`select string_agg(distinct table_name || ':' || privilege_type || ':' || grantee, ',')
    from information_schema.role_table_grants where table_schema = 'public'
    and grantee in ('anon','authenticated') and privilege_type <> 'SELECT'`), '');
});

test('row level security is enabled on every table', () => {
  assert.equal(sql(`select coalesce(string_agg(relname, ','), '') from pg_class
    where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity`), '');
});

test('anonymous visitors can execute no function and read only public data', () => {
  assert.equal(sql(`select coalesce(string_agg(proname, ','), '') from pg_proc
    where pronamespace in ('public'::regnamespace, 'private'::regnamespace)
    and has_function_privilege('anon', oid, 'execute')`), '');
  assert.equal(as(null, 'select count(*) from public.tracks'), '8');
  for (const table of ['profiles', 'teams', 'submissions', 'email_outbox', 'audit_log']) {
    fails(() => as(null, `select * from public.${table}`), 'permission denied');
  }
});

test('internal and service functions are closed to signed-in users', () => {
  const u = participant();
  fails(() => as(u.id, 'select * from public.claim_emails(1)'), 'permission denied');
  fails(() => as(u.id, `select private.enqueue('a@b.co','announcement','{}','k')`), 'permission denied');
  fails(() => as(u.id, 'select * from public.email_outbox'), 'permission denied');
});

test('a participant cannot read another participant, team or entry', () => {
  const t = team();
  join(t);
  save(t.owner, true, 0);
  invite(t.owner, newUser().email);
  const outsider = participant();
  const count = (table) => as(outsider.id, `select count(*) from public.${table}`);
  assert.equal(count('profiles'), '1');
  for (const table of ['teams', 'team_members', 'team_invitations', 'submissions', 'submission_revisions', 'audit_log']) {
    assert.equal(count(table), '0', table);
  }
  const dash = JSON.parse(as(outsider.id, 'select public.get_my_dashboard()'));
  assert.equal(dash.team, null);
  assert.equal(dash.submission, null);
  assert.deepEqual(dash.invitations, []);
});

test('a participant cannot change their own status or role', () => {
  const u = participant();
  fails(() => as(u.id, `update public.profiles set status = 'registered'`), 'permission denied');
  fails(() => as(u.id, `insert into public.user_roles values (${q(u.id)}, 'admin')`), 'permission denied');
});

test('registration needs sign-in, a verified email, current terms and runs once', () => {
  fails(() => as(null, registerSql()), 'permission denied');
  const unverified = newUser({ verified: false });
  fails(() => as(unverified.id, registerSql()), 'email_not_verified');
  const u = newUser();
  fails(() => as(u.id, `select public.register('Ada', '', 'solo', '', false, 'old')`), 'terms_outdated');
  as(u.id, registerSql());
  fails(() => as(u.id, registerSql()), 'already_registered');
  assert.equal(sql(`select count(*) from public.email_outbox where dedupe_key = 'registration:${u.id}'`), '1');
});

test('names that carry links or markup are refused', () => {
  for (const name of ['Win at http://bad.example', 'see www.bad', '<b>x</b>', 'claim-prize.com now']) {
    const u = newUser();
    fails(() => as(u.id, `select public.register(${q(name)}, '', 'solo', '', false, 'draft-2026-12-24')`), 'invalid_name');
  }
});

test('registration closes', () => {
  sql(`update public.event_settings set registration_closes_at = now() - interval '1 second'`);
  fails(() => as(newUser().id, registerSql()), 'registration_closed');
  window('building');
});

test('Kiro interest is optional and defaults to false', () => {
  const u = newUser();
  as(u.id, `select public.register('Ada', null, 'solo', null, null, 'draft-2026-12-24')`);
  assert.equal(sql(`select kiro_interest from public.profiles where user_id = ${q(u.id)}`), 'f');
});
