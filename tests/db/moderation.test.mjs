import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { as, sql, q, fails, window, participant, team, join, COMPLETE } from './helpers.mjs';

const save = (user, revision, submit = true) => as(user.id, `select public.save_submission(${[
  COMPLETE.title, COMPLETE.summary, COMPLETE.problem, COMPLETE.solution, COMPLETE.track,
  COMPLETE.repo, COMPLETE.demo, ''].map(q).join(', ')}, ${submit}, ${revision})`);
const staff = (role) => {
  const u = participant('Staff Person');
  sql(`insert into public.user_roles values (${q(u.id)}, ${q(role)})`);
  return u;
};
const entry = (where) => sql(`select status from public.submissions where ${where}`);
const disqualify = (mod, user) => as(mod.id,
  `select public.admin_set_participant_status(${q(user.id)}, 'disqualified', 'Broke the rules')`);

before(() => window('building'));

test('an entry withdrawn by a moderator cannot be resubmitted by its owner', () => {
  const mod = staff('moderator');
  const u = participant('Solo Builder');
  save(u, 0);
  const id = sql(`select id from public.submissions where owner_id = ${q(u.id)}`);
  as(mod.id, `select public.admin_set_submission_status(${q(id)}, 'withdrawn', 'Plagiarised work')`);
  fails(() => save(u, 1), 'entry_locked');
  fails(() => save(u, 1, false), 'entry_locked');
  assert.equal(entry(`id = ${q(id)}`), 'withdrawn');
  as(mod.id, `select public.admin_set_submission_status(${q(id)}, 'submitted', 'Appeal upheld')`);
  assert.equal(save(u, 1), '2');
});

test('withdrawing your own entry does not lock it', () => {
  const u = participant('Second Thoughts');
  save(u, 0);
  as(u.id, 'select public.withdraw_submission()');
  assert.equal(save(u, 1), '2');
});

test('disqualifying a team owner hands the team to another member', () => {
  const mod = staff('moderator');
  const t = team();
  const member = join(t);
  disqualify(mod, t.owner);
  assert.equal(sql(`select owner_id from public.teams where id = ${q(t.id)}`), member.id);
  assert.equal(sql(`select count(*) from public.team_members where user_id = ${q(t.owner.id)}`), '0');
});

test('a disqualified solo builder has no entry left for judging', () => {
  const mod = staff('moderator');
  const u = participant('Rule Breaker');
  save(u, 0);
  disqualify(mod, u);
  assert.equal(entry(`owner_id = ${q(u.id)}`), 'withdrawn');
});

test('disqualifying the only member closes the team and its entry', () => {
  const mod = staff('moderator');
  const t = team();
  save(t.owner, 0);
  disqualify(mod, t.owner);
  assert.equal(entry(`team_id = ${q(t.id)}`), 'withdrawn');
  assert.equal(sql(`select disbanded_at is not null from public.teams where id = ${q(t.id)}`), 't');
});

test('only the email worker can defer a message, and deferring costs no attempt', () => {
  const u = participant('Mail Reader');
  const id = sql(`select id from public.email_outbox where dedupe_key = 'registration:${u.id}'`);
  sql(`update public.email_outbox set attempts = 3 where id = ${id}`);
  fails(() => as(u.id, `select public.defer_email(${id})`), 'permission denied');
  as('service', `select public.defer_email(${id})`);
  assert.equal(sql(`select attempts || ' ' || (next_attempt_at > now()) from public.email_outbox where id = ${id}`), '2 true');
});

const count = (where) => sql(`select count(*) from public.email_outbox where ${where}`);

test('re-saving a submitted entry does not email the team again within the hour', () => {
  const t = team();
  join(t);
  save(t.owner, 0); save(t.owner, 1); save(t.owner, 2);
  assert.equal(count(`template = 'submission_received' and to_email = ${q(t.owner.email)}`), '1');
});

test('invitations are capped per recipient and names cannot carry addresses', () => {
  const victim = 'victim@example.test';
  const senders = [team(), team()];
  for (let i = 0; i < 3; i++) {
    const id = as(senders[0].owner.id, `select public.invite_member(${q(victim)})`);
    as(senders[0].owner.id, `select public.revoke_invitation(${q(id)})`);
  }
  fails(() => as(senders[1].owner.id, `select public.invite_member(${q(victim)})`), 'rate_limited');
  assert.equal(count(`to_email = ${q(victim)}`), '0');
  const u = participant('Namer');
  for (const name of ['Claim prize: evil.app/win', 'verify at pay.co.zw', 'WIN at 1.2.3.4']) {
    fails(() => as(u.id, `select public.create_team(${q(name)})`), 'invalid_name');
  }
});

test('deleting the only member closes the team, withdraws its entry and purges mail', () => {
  const t = team();
  save(t.owner, 0);
  sql(`delete from auth.users where id = ${q(t.owner.id)}`);
  assert.equal(entry(`team_id = ${q(t.id)}`), 'withdrawn');
  assert.equal(sql(`select disbanded_at is not null from public.teams where id = ${q(t.id)}`), 't');
  assert.equal(count(`to_email = ${q(t.owner.email)}`), '0');
});

test('withdrawing does not dodge disqualification, and reinstating does not re-register', () => {
  const mod = staff('moderator');
  const u = participant('Quick Leaver');
  as(u.id, 'select public.withdraw_registration()');
  disqualify(mod, u);
  fails(() => as(u.id, `select public.register('Again', '', 'solo', '', false, 'draft-2026-12-24')`), 'not_allowed');
  as(mod.id, `select public.admin_set_participant_status(${q(u.id)}, 'registered', 'Appeal upheld')`);
  assert.equal(sql(`select status from public.profiles where user_id = ${q(u.id)}`), 'withdrawn');
});

test('only the owner and the invitee can read an invited address', () => {
  const t = team();
  const member = join(t);
  as(t.owner.id, `select public.invite_member('later@example.test')`);
  const visible = (user) => as(user.id, `select count(*) from public.team_invitations where email = 'later@example.test'`);
  assert.equal(visible(t.owner), '1');
  assert.equal(visible(member), '0');
});

test('restoring a locked draft unlocks it without submitting it', () => {
  const mod = staff('moderator');
  const u = participant('Drafter');
  save(u, 0, false);
  const id = sql(`select id from public.submissions where owner_id = ${q(u.id)}`);
  const set = (status) => as(mod.id, `select public.admin_set_submission_status(${q(id)}, '${status}', 'Checked entry')`);
  set('withdrawn');
  set('submitted');
  assert.equal(entry(`id = ${q(id)}`), 'draft');
});
