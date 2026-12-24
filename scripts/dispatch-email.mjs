// Server-only transactional email dispatcher for the Supabase outbox.
// Required secrets: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, RESEND_API_KEY, EMAIL_FROM.
// Required setting: SITE_URL (public https address, used for links in messages).
// Never import this module into browser code or publish its environment.
import { pathToFileURL } from 'node:url';

const required = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'RESEND_API_KEY', 'EMAIL_FROM', 'SITE_URL'];
const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));

const when = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : `${new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Harare', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit',
  }).format(d)} (Africa/Harare, UTC+2)`;
};

const content = (row) => {
  const p = row.payload ?? {};
  switch (row.template) {
    case 'registration_confirmed':
      return ['Registration confirmed', 'Your MUSITU Christmas Codefest registration is confirmed.',
        'Manage your team and project from your dashboard.'];
    case 'team_invitation':
      return ['You have a Codefest team invitation',
        `You have been invited to join ${p.team ?? 'a team'} at MUSITU Christmas Codefest.`,
        `Sign in with this email address, register, then accept.${when(p.expires_at) ? ` The invitation expires ${when(p.expires_at)}.` : ''}`];
    case 'invitation_accepted':
      return ['Your invitation was accepted',
        `${p.member ?? 'Someone'} has joined your team${p.team ? `, ${p.team}` : ''}.`, ''];
    case 'submission_received':
      return ['Project submission received',
        `We received “${p.title ?? 'your project'}” (revision ${p.revision ?? '—'}).`,
        p.late ? 'This entry was recorded as late and is subject to the published late-submission policy.' : 'Your entry is recorded as submitted.'];
    case 'announcement':
      return [p.title ?? 'MUSITU Christmas Codefest announcement', p.body ?? '', ''];
    case 'deadline_reminder':
      return ['Codefest submission deadline reminder',
        'The project submission deadline is approaching. Please review your project and submit it before the deadline.',
        when(p.deadline) ? `Deadline: ${when(p.deadline)}` : 'Check the event website for the deadline.'];
    default:
      throw new Error(`unsupported_template:${String(row.template)}`);
  }
};

export function renderEmail(row, siteUrl) {
  const [subject, message, extra] = content(row);
  const link = new URL('app.html', siteUrl.replace(/\/?$/, '/')).href;
  const text = [message, extra, `Your dashboard: ${link}`, 'MUSITU Christmas Codefest 2026/27', 'Support: support@mftintelligence.com']
    .filter(Boolean).join('\n\n');
  const html = `<!doctype html><html lang="en"><body style="font-family:Arial,sans-serif;line-height:1.6;color:#18352b"><main style="max-width:600px;margin:auto;padding:24px"><p style="color:#7a5a14;font-weight:bold">MUSITU CHRISTMAS CODEFEST 2026/27</p><h1>${escapeHtml(subject)}</h1><p>${escapeHtml(message)}</p>${extra ? `<p>${escapeHtml(extra)}</p>` : ''}<p><a href="${escapeHtml(link)}">Open your dashboard</a></p><hr><p>2–12 January 2027 · Africa/Harare (UTC+2)</p><p>Support: <a href="mailto:support@mftintelligence.com">support@mftintelligence.com</a></p></main></body></html>`;
  return { subject, text, html };
}

/** New Supabase keys (sb_…) are not JWTs and go in `apikey` only; legacy keys use both headers. */
const supabaseHeaders = (key) => ({
  apikey: key,
  ...(key.startsWith('sb_') ? {} : { authorization: `Bearer ${key}` }),
  'content-type': 'application/json',
});

async function request(url, key, body, fetchImpl) {
  const response = await fetchImpl(url, {
    method: 'POST',
    headers: supabaseHeaders(key),
    body: JSON.stringify(body),
  });
  const raw = await response.text();
  let data = {};
  try { data = raw ? JSON.parse(raw) : {}; } catch { data = {}; }
  if (!response.ok) throw new Error(`http_${response.status}`);
  return data;
}

const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));

/** Claims and sends one batch. `limited` is true when the provider refused for rate or quota. */
export async function dispatchBatch(env = process.env, fetchImpl = fetch, limit = 20, pauseMs = 0) {
  for (const key of required) if (!env[key]) throw new Error(`missing_env:${key}`);
  const base = env.SUPABASE_URL.replace(/\/$/, '');
  const rpc = (name, body) => request(`${base}/rest/v1/rpc/${name}`, env.SUPABASE_SERVICE_ROLE_KEY, body, fetchImpl);
  const rows = await rpc('claim_emails', { p_limit: Math.min(Math.max(Number(limit) || 20, 1), 100) });
  if (!Array.isArray(rows)) throw new Error('invalid_outbox_response');
  const results = [];
  let limited = false;
  for (const row of rows) {
    if (limited) {
      await rpc('defer_email', { p_id: row.id });
      continue;
    }
    try {
      const mail = renderEmail(row, env.SITE_URL);
      const response = await fetchImpl('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          authorization: `Bearer ${env.RESEND_API_KEY}`,
          'content-type': 'application/json',
          'Idempotency-Key': String(row.dedupe_key),
        },
        body: JSON.stringify({ from: env.EMAIL_FROM, to: [row.to_email], ...mail }),
      });
      if (response.status === 429) {
        limited = true;
        await rpc('defer_email', { p_id: row.id });
        continue;
      }
      if (!response.ok) throw new Error(`provider_http_${response.status}`);
      await rpc('finish_email', { p_id: row.id, p_ok: true, p_error: null });
      results.push({ id: row.id, sent: true });
    } catch (error) {
      const safeError = String(error?.message ?? 'delivery_failed').slice(0, 120);
      try {
        await rpc('finish_email', { p_id: row.id, p_ok: false, p_error: safeError });
      } catch {
        // Do not print recipient, payload, provider response or credentials.
        console.error(`Could not record email failure for outbox item ${row.id}`);
      }
      results.push({ id: row.id, sent: false, error: safeError });
    }
    if (pauseMs) await sleep(pauseMs);
  }
  return Object.defineProperties(results, { claimed: { value: rows.length }, limited: { value: limited } });
}

/** One scheduled run: queue due reminders, then drain the queue within a time budget. */
export async function run(env = process.env, fetchImpl = fetch, { pauseMs = 250, budgetMs = 4 * 60_000 } = {}) {
  for (const key of required) if (!env[key]) throw new Error(`missing_env:${key}`);
  const base = env.SUPABASE_URL.replace(/\/$/, '');
  const reminders = await request(`${base}/rest/v1/rpc/enqueue_deadline_reminders`, env.SUPABASE_SERVICE_ROLE_KEY, {}, fetchImpl);
  const summary = { event: 'email_dispatch', reminders: Number(reminders) || 0, sent: 0, failed: 0, limited: false };
  const stopAt = Date.now() + budgetMs;
  let batch;
  do {
    batch = await dispatchBatch(env, fetchImpl, 20, pauseMs);
    summary.sent += batch.filter((r) => r.sent).length;
    summary.failed += batch.filter((r) => !r.sent).length;
    summary.limited = batch.limited;
  } while (batch.claimed === 20 && !batch.limited && Date.now() < stopAt);
  return summary;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const summary = await run();
    console.log(JSON.stringify(summary));
    // A failed scheduled run is the alert that something needs attention.
    if (summary.failed || summary.limited) process.exitCode = 1;
  } catch (error) {
    console.error(JSON.stringify({ event: 'email_dispatch_error', error: String(error?.message ?? 'failed').slice(0, 120) }));
    process.exitCode = 1;
  }
}
