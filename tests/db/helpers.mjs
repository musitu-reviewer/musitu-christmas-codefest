import { spawn, execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';

const args = ['-X', '-q', '-t', '-A', '-v', 'ON_ERROR_STOP=1'];

/** SQL string literal. */
export const q = (v) => (v === null ? 'null' : `'${String(v).replaceAll("'", "''")}'`);

/** Run as the database owner. */
export const sql = (text) => execFileSync('psql', [...args, '-c', text], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

const wrap = (user, text) => {
  const role = user ? (user === 'service' ? 'service_role' : 'authenticated') : 'anon';
  const sub = user && user !== 'service' ? user : '';
  return `begin; set local role ${role}; set local request.jwt.claim.sub = ${q(sub)}; ${text}; commit;`;
};

/** Run as a signed-in user id, 'service', or null for an anonymous visitor. */
export const as = (user, text) => sql(wrap(user, text));

/** Non-blocking version, for genuine concurrency. Resolves to { ok, out, err }. */
export const asAsync = (user, text) => new Promise((resolve) => {
  const child = spawn('psql', [...args, '-c', wrap(user, text)]);
  let out = '', err = '';
  child.stdout.on('data', (d) => (out += d));
  child.stderr.on('data', (d) => (err += d));
  child.on('close', (code) => resolve({ ok: code === 0, out: out.trim(), err }));
});

export const fails = (fn, pattern) =>
  assert.throws(fn, (e) => new RegExp(pattern).test(String(e.stderr)) || assert.fail(String(e.stderr)));

export function newUser({ verified = true, email } = {}) {
  const id = randomUUID();
  const address = email ?? `u-${id.slice(0, 13)}@example.test`;
  sql(`insert into auth.users values (${q(id)}, ${q(address)}, ${verified ? 'now()' : 'null'})`);
  return { id, email: address };
}

const TERMS = 'draft-2026-12-24';
export const registerSql = (name = 'Test Builder') =>
  `select public.register(${q(name)}, 'Zimbabwe', 'undecided', 'agentic-ai', false, ${q(TERMS)})`;

export function participant(name) {
  const u = newUser();
  as(u.id, registerSql(name));
  return u;
}

/** Move the event window so that "now" is where a test needs it. */
export const window = (phase) => {
  const at = {
    before: ['-1 day', '+1 day', '+8 days'],
    building: ['-1 day', '-1 hour', '+7 days'],
    closed: ['-10 days', '-9 days', '-1 hour'],
  }[phase];
  sql(`update public.event_settings set late_policy = 'reject', late_until = null,
    registration_opens_at = now() + interval '${at[0]}', registration_closes_at = now() + interval '30 days',
    event_opens_at = now() + interval '${at[1]}', submissions_close_at = now() + interval '${at[2]}',
    judging_ends_at = now() + interval '40 days', results_at = now() + interval '41 days'`);
};

let teamNo = 0;
export function team() {
  const owner = participant('Team Owner');
  const id = as(owner.id, `select public.create_team(${q(`Team ${process.pid} ${++teamNo}`)})`);
  return { id, owner };
}

export const invite = (owner, email) => as(owner.id, `select public.invite_member(${q(email)})`);

export function join(t) {
  const u = participant('Member');
  as(u.id, `select public.respond_invitation(${q(invite(t.owner, u.email))}, true)`);
  return u;
}

export const COMPLETE = {
  title: 'Harvest Ledger',
  summary: 'A ledger that helps smallholder farmers plan sales.',
  problem: 'Farmers lose income because they cannot forecast prices.',
  solution: 'An agent forecasts prices and explains its confidence.',
  track: 'ai-for-africa',
  repo: 'https://github.com/example/harvest',
  demo: 'https://demo.example.org/app',
  video: '',
};
export const save = (user, submit, revision, over = {}) => {
  const f = { ...COMPLETE, ...over };
  return as(user.id, `select public.save_submission(${[f.title, f.summary, f.problem, f.solution, f.track, f.repo, f.demo, f.video].map(q).join(', ')}, ${submit}, ${revision})`);
};
