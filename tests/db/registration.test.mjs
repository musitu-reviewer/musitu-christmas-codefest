import test, { before } from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { as, asAsync, sql, q, fails, newUser, participant, window, registerSql } from './helpers.mjs';

// Read at import, before any test moves the event window.
const seeded = JSON.parse(sql('select row_to_json(s) from public.event_settings s'));
const event = JSON.parse(readFileSync(new URL('../../config/event.json', import.meta.url), 'utf8'));

before(() => window('building'));

const TERMS = 'draft-2026-12-24';
const registerAs = (id, name, preference = 'solo') =>
  as(id, `select public.register(${q(name)}, '', ${q(preference)}, '', false, true, ${q(TERMS)})`);
const update = (id, { name = 'Ada', country = '', preference = 'solo', track = '' } = {}) =>
  as(id, `select public.update_profile(${q(name)}, ${q(country)}, ${q(preference)}, ${q(track)}, false)`);
const field = (id, column) => sql(`select ${column} from public.profiles where user_id = ${q(id)}`);

test('a fresh database is closed to registration and matches the published dates', () => {
  assert.equal(seeded.registration_open, false);
  const pairs = { event_opens_at: 'opens', submissions_close_at: 'deadline', judging_ends_at: 'judgingEnds', results_at: 'results' };
  for (const [column, key] of Object.entries(pairs)) assert.equal(Date.parse(seeded[column]), Date.parse(event[key]), column);
});

test('nobody can register until the organiser opens registration', () => {
  sql('update public.event_settings set registration_open = false');
  const u = newUser();
  fails(() => registerAs(u.id, 'Ada'), 'registration_closed');
  assert.equal(JSON.parse(as(u.id, 'select public.get_my_dashboard()')).registration_open, false);
  window('building');
  assert.equal(JSON.parse(as(u.id, 'select public.get_my_dashboard()')).registration_open, true);
});

test('this release holds registration tables only', () => {
  assert.equal(sql(`select string_agg(relname, ',' order by relname) from pg_class
    where relnamespace = 'public'::regnamespace and relkind = 'r'`), 'event_settings,profiles,tracks');
});

test('clients have no direct write access to any table', () => {
  assert.equal(sql(`select coalesce(string_agg(distinct table_name || ':' || privilege_type || ':' || grantee, ','), '')
    from information_schema.role_table_grants where table_schema = 'public'
    and grantee in ('anon','authenticated') and privilege_type <> 'SELECT'`), '');
  const u = participant();
  fails(() => as(u.id, `update public.profiles set status = 'registered'`), 'permission denied');
  fails(() => as(u.id, `delete from public.profiles`), 'permission denied');
  fails(() => as(u.id, `update public.event_settings set terms_version = 'x'`), 'permission denied');
});

test('row level security is enabled on every table', () => {
  assert.equal(sql(`select coalesce(string_agg(relname, ','), '') from pg_class
    where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity`), '');
});

test('signed-in users can execute the four registration functions and nothing else', () => {
  const callable = (role) => sql(`select coalesce(string_agg(proname, ',' order by proname), '') from pg_proc
    where pronamespace = 'public'::regnamespace
    and has_function_privilege('${role}', oid, 'execute')`);
  assert.equal(callable('authenticated'), 'get_my_dashboard,register,update_profile,withdraw_registration');
  assert.equal(callable('anon'), '');
});


test('public RPCs are invoker wrappers and privileged implementations stay in the private schema', () => {
  const publicDefiners = sql(`select coalesce(string_agg(proname, ',' order by proname), '') from pg_proc
    where pronamespace = 'public'::regnamespace
    and proname in ('register', 'update_profile', 'withdraw_registration', 'get_my_dashboard')
    and prosecdef`);
  assert.equal(publicDefiners, '');

  const privateDefiners = sql(`select coalesce(string_agg(proname, ',' order by proname), '') from pg_proc
    where pronamespace = 'private'::regnamespace
    and proname in ('register', 'update_profile', 'withdraw_registration', 'get_my_dashboard')
    and prosecdef`);
  assert.equal(privateDefiners, 'get_my_dashboard,register,update_profile,withdraw_registration');

  const privateCallable = (role) => sql(`select coalesce(string_agg(proname, ',' order by proname), '') from pg_proc
    where pronamespace = 'private'::regnamespace
    and proname in ('register', 'update_profile', 'withdraw_registration', 'get_my_dashboard')
    and has_function_privilege('${role}', oid, 'execute')`);
  assert.equal(privateCallable('authenticated'), 'get_my_dashboard,register,update_profile,withdraw_registration');
  assert.equal(privateCallable('anon'), '');
});

test('anonymous visitors read public event data but no profiles', () => {
  assert.equal(as(null, 'select count(*) from public.tracks'), '8');
  assert.equal(as(null, 'select count(*) from public.event_settings'), '1');
  fails(() => as(null, 'select * from public.profiles'), 'permission denied');
});

test('a participant sees only their own profile', () => {
  const a = participant('Ada');
  const b = participant('Ben');
  assert.equal(as(a.id, 'select string_agg(user_id::text, \',\') from public.profiles'), a.id);
  const dash = JSON.parse(as(b.id, 'select public.get_my_dashboard()'));
  assert.equal(dash.email, b.email);
  assert.equal(dash.profile.display_name, 'Ben');
});

test('registration needs sign-in, a verified email and the current terms', () => {
  fails(() => as(null, registerSql()), 'permission denied');
  const unverified = newUser({ verified: false });
  fails(() => as(unverified.id, registerSql()), 'email_not_verified');
  fails(() => as(unverified.id, 'select public.get_my_dashboard()'), 'email_not_verified');
  const u = newUser();
  fails(() => as(u.id, `select public.register('Ada', '', 'solo', '', false, true, 'old')`), 'terms_outdated');
  fails(() => as(u.id, `select public.register('Ada', '', 'solo', '', false, true, null)`), 'terms_outdated');
});


test('registration requires an affirmative age attestation and records its timestamp', () => {
  const u = newUser();
  fails(() => as(u.id, `select public.register('Ada', '', 'solo', '', false, false, ${q(TERMS)})`), 'age_attestation_required');
  as(u.id, `select public.register('Ada', '', 'solo', '', false, true, ${q(TERMS)})`);
  assert.match(field(u.id, 'age_attested_at'), /^\d{4}-\d{2}-\d{2}/);
});

test('a second registration is refused and changes nothing', () => {
  const u = newUser();
  registerAs(u.id, 'First');
  fails(() => registerAs(u.id, 'Second'), 'already_registered');
  assert.equal(field(u.id, 'display_name'), 'First');
});

test('a simultaneous second request cannot overwrite the first', async () => {
  const u = newUser();
  const first = asAsync(u.id, `select public.register('First', '', 'solo', '', false, true, ${q(TERMS)}); select pg_sleep(1.5)`);
  // Start the second while the first is still uncommitted, so neither sees the other's row.
  await new Promise((ok) => setTimeout(ok, 500));
  const second = asAsync(u.id, `select public.register('Second', '', 'solo', '', false, true, ${q(TERMS)})`);
  const [a, b] = await Promise.all([first, second]);
  assert.equal(a.ok, true, a.err);
  assert.equal(b.ok, false, 'the second request must be refused');
  assert.match(b.err, /already_registered/);
  assert.equal(field(u.id, 'display_name'), 'First');
});

test('registration opens and closes on time', () => {
  sql(`update public.event_settings set registration_opens_at = now() + interval '1 hour'`);
  fails(() => registerAs(newUser().id, 'Early'), 'registration_closed');
  window('building');
  sql(`update public.event_settings set registration_closes_at = now() - interval '1 second'`);
  fails(() => registerAs(newUser().id, 'Late'), 'registration_closed');
  window('building');
});

test('ordinary names with full stops are accepted', () => {
  for (const name of ['T.Moyo', 'Dr.Dube', 'J. Smith Jr.', 'Mary-Jane St.John']) registerAs(newUser().id, name);
});

test('names that carry links or markup are refused, on registration and on edit', () => {
  const editor = participant();
  for (const name of ['Win at http://bad.example', 'see www.bad', '<b>x</b>', 'claim-prize.com now', 'win.co.zw', 'bit.ly', '10.0.0.1', 'a@b', 'x', 'y'.repeat(61)]) {
    fails(() => registerAs(newUser().id, name), 'invalid_name');
    fails(() => update(editor.id, { name }), 'invalid_name');
  }
});

test('invalid choices are refused', () => {
  const u = participant();
  fails(() => registerAs(newUser().id, 'Ada', 'captain'), 'invalid_team_preference');
  fails(() => update(u.id, { preference: 'captain' }), 'invalid_team_preference');
  fails(() => update(u.id, { country: 'x'.repeat(61) }), 'invalid_country');
  fails(() => update(u.id, { track: 'no-such-track' }), 'invalid_track');
});

test('Kiro interest is optional and defaults to false', () => {
  const u = newUser();
  as(u.id, `select public.register('Ada', null, 'solo', null, null, true, ${q(TERMS)})`);
  assert.equal(field(u.id, 'kiro_interest'), 'f');
});

test('the track preference is fixed once submissions close', () => {
  const u = participant();
  window('closed');
  fails(() => update(u.id, { track: 'responsible-ai' }), 'track_locked');
  assert.equal(field(u.id, 'track_id'), '1');
  update(u.id, { track: 'agentic-ai', name: 'Still editable' });
  assert.equal(field(u.id, 'display_name'), 'Still editable');
  window('building');
  update(u.id, { track: 'responsible-ai' });
  assert.equal(field(u.id, 'track_id'), '5');
});

test('a participant can withdraw at any time and register again while open', () => {
  const u = participant();
  window('closed');
  as(u.id, 'select public.withdraw_registration()');
  assert.equal(field(u.id, 'status'), 'withdrawn');
  fails(() => update(u.id), 'not_registered');
  fails(() => as(u.id, 'select public.withdraw_registration()'), 'not_registered');
  window('building');
  registerAs(u.id, 'Back again');
  assert.equal(field(u.id, 'status'), 'registered');
});

test('a disqualified participant cannot register, edit or withdraw', () => {
  const u = participant();
  sql(`update public.profiles set status = 'disqualified' where user_id = ${q(u.id)}`);
  fails(() => registerAs(u.id, 'Again'), 'not_allowed');
  fails(() => update(u.id), 'not_registered');
  fails(() => as(u.id, 'select public.withdraw_registration()'), 'not_registered');
});

test('deleting an account removes its registration', () => {
  const u = participant();
  sql(`delete from auth.users where id = ${q(u.id)}`);
  assert.equal(sql(`select count(*) from public.profiles where user_id = ${q(u.id)}`), '0');
});
