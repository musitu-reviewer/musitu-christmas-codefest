// Server-only transactional email dispatcher for the Supabase outbox.
// Required secrets: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, RESEND_API_KEY, EMAIL_FROM.
// Never import this module into browser code or publish its environment.
import { pathToFileURL } from 'node:url';

const required = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'RESEND_API_KEY', 'EMAIL_FROM'];
const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));

const content = (row) => {
  const p = row.payload ?? {};
  switch (row.template) {
    case 'registration_confirmed':
      return ['Registration confirmed', 'Your MUSITU Christmas Codefest registration is confirmed.',
        'Keep an eye on your inbox for event updates.'];
    case 'team_invitation':
      return ['You have a Codefest team invitation',
        `You have been invited to join ${p.team ?? 'a team'} at MUSITU Christmas Codefest.`,
        p.expires_at ? `Invitation expires: ${p.expires_at}` : 'Sign in with the invited email address to respond.'];
    case 'submission_received':
      return ['Project submission received',
        `We received “${p.title ?? 'your project'}” (revision ${p.revision ?? '—'}).`,
        p.late ? 'This entry was recorded as late and is subject to the published late-submission policy.' : 'Your entry is recorded as submitted.'];
    case 'announcement':
      return [p.title ?? 'MUSITU Christmas Codefest announcement', p.body ?? '', ''];
    case 'deadline_reminder':
      return ['Codefest submission deadline reminder',
        'The project submission deadline is approaching. Please review your project and submit it before the deadline.',
        p.deadline ? `Deadline: ${p.deadline} (Africa/Harare, UTC+2)` : 'Check the event website for the deadline.'];
    default:
      throw new Error(`unsupported_template:${String(row.template)}`);
  }
};

export function renderEmail(row) {
  const [subject, message, extra] = content(row);
  const text = [message, extra, 'MUSITU Christmas Codefest 2026/27', 'Support: support@mftintelligence.com']
    .filter(Boolean).join('\n\n');
  const html = `<!doctype html><html lang="en"><body style="font-family:Arial,sans-serif;line-height:1.6;color:#18352b"><main style="max-width:600px;margin:auto;padding:24px"><p style="color:#9a762c;font-weight:bold">MUSITU CHRISTMAS CODEFEST 2026/27</p><h1>${escapeHtml(subject)}</h1><p>${escapeHtml(message)}</p>${extra ? `<p>${escapeHtml(extra)}</p>` : ''}<hr><p>2–12 January 2027 · Africa/Harare (UTC+2)</p><p>Support: <a href="mailto:support@mftintelligence.com">support@mftintelligence.com</a></p></main></body></html>`;
  return { subject, text, html };
}

async function request(url, key, body, fetchImpl) {
  const response = await fetchImpl(url, {
    method: 'POST',
    headers: { apikey: key, authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const raw = await response.text();
  let data = {};
  try { data = raw ? JSON.parse(raw) : {}; } catch { data = {}; }
  if (!response.ok) throw new Error(`http_${response.status}`);
  return data;
}

export async function dispatchBatch(env = process.env, fetchImpl = fetch, limit = 20) {
  for (const key of required) if (!env[key]) throw new Error(`missing_env:${key}`);
  const base = env.SUPABASE_URL.replace(/\/$/, '');
  // Queue the deadline reminder window before claiming due messages. The database
  // dedupe key makes this safe to run every five minutes.
  await request(`${base}/rest/v1/rpc/enqueue_deadline_reminders`, env.SUPABASE_SERVICE_ROLE_KEY, {}, fetchImpl);
  const rows = await request(`${base}/rest/v1/rpc/claim_emails`, env.SUPABASE_SERVICE_ROLE_KEY,
    { p_limit: Math.min(Math.max(Number(limit) || 20, 1), 100) }, fetchImpl);
  if (!Array.isArray(rows)) throw new Error('invalid_outbox_response');
  const results = [];
  for (const row of rows) {
    try {
      const mail = renderEmail(row);
      const response = await fetchImpl('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          authorization: `Bearer ${env.RESEND_API_KEY}`,
          'content-type': 'application/json',
          'Idempotency-Key': String(row.dedupe_key),
        },
        body: JSON.stringify({ from: env.EMAIL_FROM, to: [row.to_email], ...mail }),
      });
      if (!response.ok) throw new Error(`provider_http_${response.status}`);
      await request(`${base}/rest/v1/rpc/finish_email`, env.SUPABASE_SERVICE_ROLE_KEY,
        { p_id: row.id, p_ok: true, p_error: null }, fetchImpl);
      results.push({ id: row.id, sent: true });
    } catch (error) {
      const safeError = String(error?.message ?? 'delivery_failed').slice(0, 120);
      try {
        await request(`${base}/rest/v1/rpc/finish_email`, env.SUPABASE_SERVICE_ROLE_KEY,
          { p_id: row.id, p_ok: false, p_error: safeError }, fetchImpl);
      } catch {
        // Do not print recipient, payload, provider response or credentials.
        console.error(`Could not record email failure for outbox item ${row.id}`);
      }
      results.push({ id: row.id, sent: false, error: safeError });
    }
  }
  return results;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const results = await dispatchBatch();
    const sent = results.filter((r) => r.sent).length;
    console.log(`Email batch complete: ${sent}/${results.length} sent.`);
    if (results.some((r) => !r.sent)) process.exitCode = 1;
  } catch (error) {
    console.error(String(error?.message ?? 'email_dispatch_failed'));
    process.exitCode = 1;
  }
}
