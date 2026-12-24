import test from 'node:test';
import assert from 'node:assert/strict';
import { dispatchBatch, renderEmail, run } from '../../scripts/dispatch-email.mjs';

const env = {
  SUPABASE_URL: 'https://project.example',
  SUPABASE_SERVICE_ROLE_KEY: 'server-only-placeholder',
  RESEND_API_KEY: 'provider-placeholder',
  EMAIL_FROM: 'Codefest <events@example.org>',
  SITE_URL: 'https://codefest.example',
};

test('email templates escape participant-controlled content', () => {
  const mail = renderEmail({ template: 'announcement', payload: { title: '<script>x</script>', body: 'Hello & welcome' } }, env.SITE_URL);
  assert.match(mail.html, /&lt;script&gt;x&lt;\/script&gt;/);
  assert.doesNotMatch(mail.html, /<script>/);
  assert.match(mail.text, /Hello & welcome/);
});

test('dispatcher sends claimed messages and marks them sent', async () => {
  const calls = [];
  const fetchMock = async (url, init) => {
    calls.push({ url, init });
    if (url.endsWith('/claim_emails')) return new Response(JSON.stringify([
      { id: 7, dedupe_key: 'registration:7', to_email: 'person@example.org', template: 'registration_confirmed', payload: {} },
    ]), { status: 200 });
    if (url === 'https://api.resend.com/emails') return new Response('{"id":"mail_1"}', { status: 200 });
    if (url.endsWith('/finish_email')) return new Response('null', { status: 200 });
    throw new Error('unexpected_url');
  };
  const result = await dispatchBatch(env, fetchMock, 10);
  assert.deepEqual(result, [{ id: 7, sent: true }]);
  assert.equal(calls.length, 3);
  assert.equal(calls[1].init.headers['Idempotency-Key'], 'registration:7');
  assert.equal(JSON.parse(calls[2].init.body).p_ok, true);
  assert.equal(calls[0].init.headers.authorization, 'Bearer server-only-placeholder');
});

test('provider failures are recorded for retry without exposing message data', async () => {
  const calls = [];
  const fetchMock = async (url, init) => {
    calls.push({ url, init });
    if (url.endsWith('/claim_emails')) return new Response(JSON.stringify([
      { id: 8, dedupe_key: 'invite:8', to_email: 'private@example.org', template: 'team_invitation', payload: { team: 'A' } },
    ]), { status: 200 });
    if (url === 'https://api.resend.com/emails') return new Response('secret provider diagnostic', { status: 503 });
    if (url.endsWith('/finish_email')) return new Response('null', { status: 200 });
    throw new Error('unexpected_url');
  };
  const result = await dispatchBatch(env, fetchMock);
  assert.deepEqual(result, [{ id: 8, sent: false, error: 'provider_http_503' }]);
  const finish = calls.find((c) => c.url.endsWith('/finish_email'));
  assert.equal(JSON.parse(finish.init.body).p_ok, false);
  assert.doesNotMatch(JSON.stringify(result), /private@example.org|secret provider diagnostic/);
});

test('dispatcher refuses to run without all server credentials', async () => {
  await assert.rejects(() => dispatchBatch({ ...env, RESEND_API_KEY: '' }, async () => {
    throw new Error('must_not_call');
  }), /missing_env:RESEND_API_KEY/);
});

test('times are shown in Harare and every message links to the dashboard', () => {
  const reminder = renderEmail({ template: 'deadline_reminder', payload: { deadline: '2027-01-09T21:59:59+00:00' } }, env.SITE_URL);
  assert.match(reminder.text, /9 January 2027.{1,6}23:59 \(Africa\/Harare/);
  const invite = renderEmail({ template: 'team_invitation', payload: { team: 'A', expires_at: '2027-01-05T10:00:00+00:00' } }, env.SITE_URL);
  assert.match(invite.text, /12:00/);
  assert.match(invite.text, /https:\/\/codefest\.example\/app\.html/);
  assert.match(invite.html, /href="https:\/\/codefest\.example\/app\.html"/);
});

test('every template the database queues can be rendered', () => {
  for (const template of ['registration_confirmed', 'team_invitation', 'invitation_accepted', 'submission_received', 'announcement', 'deadline_reminder']) {
    assert.ok(renderEmail({ template, payload: {} }, env.SITE_URL).subject);
  }
});

test('a provider limit defers the rest of the batch without using up retries', async () => {
  const calls = [];
  const rows = [1, 2, 3].map((id) => ({ id, dedupe_key: `k${id}`, to_email: 'a@example.org', template: 'registration_confirmed', payload: {} }));
  const summary = await run(env, async (url) => {
    calls.push(url.split('/').pop());
    if (url.endsWith('/enqueue_deadline_reminders')) return new Response('2');
    if (url.endsWith('/claim_emails')) return new Response(JSON.stringify(rows));
    if (new URL(url).hostname === 'api.resend.com') return new Response('{}', { status: 429 });
    return new Response(null, { status: 204 });
  }, { pauseMs: 0 });
  assert.deepEqual(summary, { event: 'email_dispatch', reminders: 2, sent: 0, failed: 0, limited: true });
  assert.deepEqual(calls, ['enqueue_deadline_reminders', 'claim_emails', 'emails', 'defer_email', 'defer_email', 'defer_email']);
});

test('new-style Supabase secret keys are not sent as bearer tokens', async () => {
  let headers;
  await dispatchBatch({ ...env, SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_placeholder' }, async (...[, init]) => {
    headers = init.headers;
    return new Response('[]');
  });
  assert.equal(headers.apikey, 'sb_secret_placeholder');
  assert.equal(headers.authorization, undefined);
});
