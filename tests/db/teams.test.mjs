import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { as, asAsync, sql, q, fails, participant, newUser, team, join, invite, save, window } from './helpers.mjs';

before(() => window('building'));

const size = (t) => sql(`select count(*) from public.team_members where team_id = ${q(t.id)}`);
const accept = (u, id) => as(u.id, `select public.respond_invitation(${q(id)}, true)`);

test('a team holds four people and no more', () => {
  const t = team();
  join(t); join(t); join(t);
  assert.equal(size(t), '4');
  fails(() => invite(t.owner, participant().email), 'team_full');
  const extra = participant();
  fails(() => sql(`insert into public.team_members values (${q(t.id)}, ${q(extra.id)})`), 'team_full');
});

test('simultaneous acceptances cannot exceed four', async () => {
  const t = team();
  join(t); join(t);
  const people = Array.from({ length: 5 }, () => participant());
  const ids = people.map((p) => invite(t.owner, p.email));
  // Each transaction holds its lock briefly so that the others overlap it.
  const results = await Promise.all(people.map((p, i) =>
    asAsync(p.id, `select public.respond_invitation(${q(ids[i])}, true); select pg_sleep(0.3)`)));
  assert.equal(results.filter((r) => r.ok).length, 1);
  assert.ok(results.filter((r) => !r.ok).every((r) => /team_full/.test(r.err)));
  assert.equal(size(t), '4');
});

test('one person cannot join two teams at once', async () => {
  const a = team(), b = team(), u = participant();
  const ids = [invite(a.owner, u.email), invite(b.owner, u.email)];
  const results = await Promise.all(ids.map((id) =>
    asAsync(u.id, `select public.respond_invitation(${q(id)}, true); select pg_sleep(0.3)`)));
  assert.equal(results.filter((r) => r.ok).length, 1);
  assert.equal(sql(`select count(*) from public.team_members where user_id = ${q(u.id)}`), '1');
});

test('duplicate, self and malformed invitations are refused', () => {
  const t = team(), u = newUser();
  invite(t.owner, u.email);
  fails(() => invite(t.owner, u.email.toUpperCase()), 'already_invited');
  fails(() => invite(t.owner, t.owner.email), 'cannot_invite_self');
  fails(() => invite(t.owner, 'not-an-address'), 'invalid_email');
});

test('invitations are limited to ten a day per person', () => {
  const t = team();
  for (let i = 0; i < 10; i++) invite(t.owner, newUser().email);
  fails(() => invite(t.owner, newUser().email), 'rate_limited');
});

test('an invitation works only for its addressee', () => {
  const t = team(), intended = participant(), thief = participant();
  const id = invite(t.owner, intended.email);
  fails(() => accept(thief, id), 'invitation_not_found');
  fails(() => as(thief.id, `select public.revoke_invitation(${q(id)})`), 'not_team_owner');
});

test('expired, rejected and revoked invitations cannot be accepted', () => {
  const t = team(), u = participant();
  let id = invite(t.owner, u.email);
  sql(`update public.team_invitations set expires_at = now() - interval '1 second' where id = ${q(id)}`);
  assert.equal(accept(u, id), 'expired');
  fails(() => accept(u, id), 'invitation_not_pending');

  id = invite(t.owner, u.email);
  assert.equal(as(u.id, `select public.respond_invitation(${q(id)}, false)`), 'rejected');
  fails(() => accept(u, id), 'invitation_not_pending');

  id = invite(t.owner, u.email);
  as(t.owner.id, `select public.revoke_invitation(${q(id)})`);
  fails(() => accept(u, id), 'invitation_not_pending');
  assert.equal(size(t), '1');
});

test('only the owner manages members', () => {
  const t = team(), m = join(t), n = join(t);
  fails(() => invite(m, newUser().email), 'not_team_owner');
  fails(() => as(m.id, `select public.remove_member(${q(n.id)})`), 'not_team_owner');
  fails(() => as(m.id, `select public.transfer_ownership(${q(m.id)})`), 'not_team_owner');
  as(t.owner.id, `select public.remove_member(${q(n.id)})`);
  assert.equal(size(t), '2');
});

test('an owner must transfer before leaving; the last member closes the team', () => {
  const t = team(), m = join(t);
  fails(() => as(t.owner.id, 'select public.leave_team()'), 'transfer_ownership_first');
  as(t.owner.id, `select public.transfer_ownership(${q(m.id)})`);
  as(t.owner.id, 'select public.leave_team()');
  save(m, true, 0);
  as(m.id, 'select public.leave_team()');
  assert.equal(sql(`select disbanded_at is not null from public.teams where id = ${q(t.id)}`), 't');
  assert.equal(sql(`select status from public.submissions where team_id = ${q(t.id)}`), 'withdrawn');
});

test('a deleted owner account hands the team to the next member', () => {
  const t = team(), m = join(t);
  sql(`delete from auth.users where id = ${q(t.owner.id)}`);
  assert.equal(sql(`select owner_id from public.teams where id = ${q(t.id)}`), m.id);
});

test('a solo entry must be withdrawn before joining or creating a team', () => {
  const u = participant(), t = team();
  save(u, false, 0);
  const id = invite(t.owner, u.email);
  fails(() => accept(u, id), 'withdraw_solo_entry_first');
  fails(() => as(u.id, `select public.create_team('Another Name')`), 'withdraw_solo_entry_first');
  as(u.id, 'select public.withdraw_submission()');
  assert.equal(accept(u, id), 'accepted');
});

test('teams are locked after the deadline, but withdrawal still works', () => {
  const t = team(), m = join(t);
  window('closed');
  fails(() => as(m.id, 'select public.leave_team()'), 'teams_locked');
  fails(() => invite(t.owner, 'late@example.test'), 'teams_locked');
  as(m.id, 'select public.withdraw_registration()');
  assert.equal(size(t), '1');
  window('building');
});
