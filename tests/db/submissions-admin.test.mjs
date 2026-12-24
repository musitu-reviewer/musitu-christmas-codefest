import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { as, asAsync, sql, q, fails, participant, team, join, save, window, COMPLETE } from './helpers.mjs';

before(() => window('building'));

const staff = (role) => {
  const u = participant(role);
  sql(`insert into public.user_roles values (${q(u.id)}, ${q(role)})`);
  return u;
};
const field = (u, column) => sql(`select ${column} from public.submissions where owner_id = ${q(u.id)}`);

test('nothing can be submitted before the event opens', () => {
  window('before');
  fails(() => save(participant(), false, 0), 'submissions_not_open');
  window('building');
});

test('drafts may be partial; a submission must be complete', () => {
  const u = participant();
  assert.equal(save(u, false, 0, { summary: '', demo: '' }), '1');
  fails(() => save(u, true, 1, { demo: '' }), 'submission_incomplete');
  assert.equal(save(u, true, 1), '2');
  assert.equal(field(u, 'status'), 'submitted');
  fails(() => save(u, false, 2, { title: '' }), 'submission_incomplete');
});

test('only https web addresses are accepted', () => {
  const u = participant();
  for (const repo of ['javascript:alert(1)', 'http://example.org', 'https://localhost/x', 'https://user@evil.example.org', 'https://a.example.org/"><script>']) {
    fails(() => save(u, false, 0, { repo }), 'invalid_url');
  }
});

test('a stale copy cannot overwrite a teammate, and every save is kept', async () => {
  const t = team(), m = join(t);
  save(t.owner, false, 0);
  fails(() => save(m, false, 0), 'stale_revision');
  save(m, false, 1, { title: 'Second title' });
  assert.equal(sql(`select count(*) from public.submission_revisions r join public.submissions s on s.id = r.submission_id where s.team_id = ${q(t.id)}`), '2');

  const fields = [COMPLETE.title, '', '', '', '', '', '', ''].map(q).join(',');
  const both = await Promise.all([t.owner, m].map((u) =>
    asAsync(u.id, `select public.save_submission(${fields}, false, 2); select pg_sleep(0.3)`)));
  assert.equal(both.filter((r) => r.ok).length, 1);
  assert.match(both.find((r) => !r.ok).err, /stale_revision/);
});

test('the deadline is enforced on the server', () => {
  const u = participant();
  save(u, true, 0);
  window('closed');
  fails(() => save(u, true, 1), 'deadline_passed');
  fails(() => as(u.id, 'select public.withdraw_submission()'), 'deadline_passed');
  sql(`update public.event_settings set late_policy = 'accept_flagged', late_until = now() + interval '1 day'`);
  save(u, true, 1);
  assert.equal(field(u, 'is_late'), 't');
  window('building');
});

test('ordinary participants are refused every organiser function', () => {
  const u = participant();
  for (const call of ['admin_overview()', 'admin_list_participants()', 'admin_list_teams()',
    'admin_list_submissions()', 'admin_list_invitations()', `admin_export('participants')`,
    `admin_publish_announcement('Hello', 'World', false)`, `admin_update_settings('{}', 'because')`,
    `admin_set_participant_status(${q(u.id)}, 'registered', 'because')`,
    `admin_remove_member(${q(u.id)}, 'because')`,
    `admin_set_submission_status(${q(u.id)}, 'withdrawn', 'because')`]) {
    fails(() => as(u.id, `select public.${call}`), 'forbidden');
  }
});

test('moderators see no email addresses and cannot export or configure', () => {
  const mod = staff('moderator');
  const rows = JSON.parse(as(mod.id, 'select public.admin_list_participants()'));
  assert.ok(rows.length > 0 && rows.every((r) => r.email === null));
  fails(() => as(mod.id, `select public.admin_export('participants')`), 'forbidden');
  fails(() => as(mod.id, `select public.admin_update_settings('{}', 'because')`), 'forbidden');
  assert.equal(as(mod.id, 'select count(*) from public.audit_log'), '0');
});

test('moderation needs a reason, takes effect and is audited', () => {
  const admin = staff('admin'), u = participant();
  fails(() => as(admin.id, `select public.admin_set_participant_status(${q(u.id)}, 'disqualified', '')`), 'reason_required');
  as(admin.id, `select public.admin_set_participant_status(${q(u.id)}, 'disqualified', 'Duplicate account')`);
  fails(() => save(u, false, 0), 'not_registered');
  assert.equal(sql(`select actor from public.audit_log where action = 'participant.disqualified' and target = ${q(u.id)}`), admin.id);
});

test('settings changes are validated and audited', () => {
  const admin = staff('admin');
  fails(() => as(admin.id, `select public.admin_update_settings('{"max_team_size": 9}', 'because')`), 'invalid_setting');
  fails(() => as(admin.id, `select public.admin_update_settings('{"late_policy": "accept_flagged"}', 'because')`), 'violates check constraint');
  as(admin.id, `select public.admin_update_settings('{"invitation_ttl_hours": 48}', 'Shorter expiry')`);
  assert.equal(sql('select invitation_ttl_hours from public.event_settings'), '48');
  assert.ok(Number(as(admin.id, `select count(*) from public.audit_log where action = 'settings.updated'`)) >= 1);
});

test('the email queue hands each message to one worker and retries are bounded', async () => {
  sql('delete from public.email_outbox');
  const people = Array.from({ length: 6 }, () => participant());
  const claims = await Promise.all([1, 2].map(() =>
    asAsync('service', `select id from public.claim_emails(100); select pg_sleep(0.3)`)));
  const ids = claims.flatMap((c) => c.out.split('\n').filter(Boolean));
  assert.equal(ids.length, people.length);
  assert.equal(new Set(ids).size, people.length);
  as('service', `select public.finish_email(${ids[0]}, true)`);
  sql('update public.email_outbox set next_attempt_at = now(), attempts = 5 where sent_at is null');
  assert.equal(as('service', 'select count(*) from public.claim_emails(100)'), '0');
});

test('deadline reminders go once, only to those who have not submitted', () => {
  sql(`delete from auth.users`);
  const done = participant(), waiting = participant();
  save(done, true, 0);
  assert.equal(as('service', 'select public.enqueue_deadline_reminders()'), '0');
  sql(`update public.event_settings set submissions_close_at = now() + interval '2 hours'`);
  assert.equal(as('service', 'select public.enqueue_deadline_reminders()'), '1');
  assert.equal(as('service', 'select public.enqueue_deadline_reminders()'), '0');
  assert.equal(sql(`select to_email from public.email_outbox where template = 'deadline_reminder'`), waiting.email);
});

test('organisers cannot re-register someone who withdrew', () => {
  const admin = staff('admin'), u = participant();
  as(u.id, 'select public.withdraw_registration()');
  fails(() => as(admin.id, `select public.admin_set_participant_status(${q(u.id)}, 'registered', 'Restore them')`), 'not_found');
});
