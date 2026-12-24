import test from 'node:test';
import assert from 'node:assert/strict';
import { dispatchBatch, renderEmail } from '../../scripts/dispatch-email.mjs';

const env = {
  SUPABASE_URL: 'https://project.example',
  SUPABASE_SERVICE_ROLE_KEY: 'server-only-placeholder',
  RESEND_API_KEY: 'provider-placeholder',
  EMAIL_FROM: 'Codefest <events@example.org>',
};

test('email templates escape participant-controlled content', () => {
  const mail = renderEmail({ template: 'announcement', payload: { title: '<script>x</script>', body: 'Hello & welcome' } });
  assert.match(mail.html, /&lt;script&gt;x&lt;\/script&gt;/);
  assert.doesNotMatch(mail.html, /<script>/);
  assert.match(mail.text, /Hello & welcome/);
});

test('dispatcher sends claimed messages and marks them sent', async () => {
  const calls = [];
  const fetchMock = async (url, init) => {
    calls.push({ url, init });
    if (url.endsWith('/enqueue_deadline_reminders')) return new Response('0', { status: 200 });
    if (url.endsWith('/claim_emails')) return new Response(JSON.stringify([
      { id: 7, dedupe_key: 'registration:7', to_email: 'person@example.org', template: 'registration_confirmed', payload: {} },
    ]), { status: 200 });
    if (url === 'https://api.resend.com/emails') return new Response('{"id":"mail_1"}', { status: 200 });
    if (url.endsWith('/finish_email')) return new Response('null', { status: 200 });
    throw new Error('unexpected_url');
  };
  const result = await dispatchBatch(env, fetchMock, 10);
  assert.deepEqual(result, [{ id: 7, sent: true }]);
  assert.equal(calls.length, 4);
  assert.ok(calls[0].url.endsWith('/enqueue_deadline_reminders'));
  assert.equal(calls[2].init.headers['Idempotency-Key'], 'registration:7');
  assert.equal(JSON.parse(calls[3].init.body).p_ok, true);
  assert.equal(calls[0].init.headers.authorization, 'Bearer server-only-placeholder');
});

test('provider failures are recorded for retry without exposing message data', async () => {
  const calls = [];
  const fetchMock = async (url, init) => {
    calls.push({ url, init });
    if (url.endsWith('/enqueue_deadline_reminders')) return new Response('0', { status: 200 });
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
