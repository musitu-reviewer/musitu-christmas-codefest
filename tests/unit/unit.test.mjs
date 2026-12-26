import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { MESSAGES, explain, harare } from '../../web/src/lib.ts';

const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const event = JSON.parse(read('config/event.json'));
const migrations = readdirSync(new URL('../../supabase/migrations', import.meta.url)).sort()
  .map((f) => read(`supabase/migrations/${f}`)).join('\n');

test('judging weights total 100', () => {
  assert.equal(event.rubric.reduce((n, r) => n + r.weight, 0), 100);
});

test('the site and the database agree on tracks and dates', () => {
  assert.equal(event.tracks.length, 8);
  for (const t of event.tracks) assert.ok(migrations.includes(`'${t.slug}', '${t.name}'`), t.slug);
  const sqlTime = (iso) => iso.replace('T', ' ').replace(/:00$/, '');
  for (const key of ['opens', 'deadline', 'judgingEnds', 'results']) {
    assert.ok(migrations.includes(`'${sqlTime(event[key])}'`), key);
  }
});

test('targets are never published as if they were figures achieved', () => {
  const published = read('config/event.json') + read('web/pages.mjs') + read('web/src/app.ts');
  assert.doesNotMatch(published, /2[, ]?000\+? (registr|participants)|1[, ]?000\+? (active|builders)|500\+? (completed|projects|submissions)/i);
});

test('every error the database raises has a readable message', () => {
  const codes = [...migrations.matchAll(/private\.fail\('([a-z_]+)'\)/g)].map((m) => m[1]);
  assert.ok(codes.length > 8);
  assert.deepEqual([...new Set(codes)].filter((c) => !Object.hasOwn(MESSAGES, c)), []);
});

test('unknown errors never leak server text', () => {
  assert.doesNotMatch(explain('relation "public.profiles" does not exist'), /profiles/);
  assert.doesNotMatch(explain('constructor'), /function/);
});

test('times show in Harare', () => {
  assert.match(harare('2027-01-09T21:59:59Z'), /9 January 2027.*23:59/);
});

test('the dashboard calls only functions that this release provides', () => {
  const app = read('web/src/app.ts');
  const called = [...app.matchAll(/rpc\('([a-z_]+)'/g)].map((m) => m[1]);
  assert.ok(called.length >= 4);
  for (const name of called) assert.ok(migrations.includes(`function public.${name}(`), name);
});

test('public text promises no sign-in method or email this release does not have', () => {
  const published = read('config/event.json') + read('web/pages.mjs') + read('web/src/app.ts');
  assert.doesNotMatch(published, /sign-in link|confirmation email is on its way|invite people by email/i);
});

test('the build refuses a secret key in browser configuration', () => {
  const jwt = `x.${Buffer.from('{"role":"service_role"}').toString('base64url')}.y`;
  for (const key of [jwt, 'sb_secret_abc']) {
    const r = spawnSync(process.execPath, ['scripts/build.mjs'], {
      cwd: new URL('../..', import.meta.url), env: { ...process.env, SUPABASE_ANON_KEY: key }, encoding: 'utf8',
    });
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /secret key/);
  }
});

test('safeguarding reviewer UI requires and submits conflict-of-interest attestation', () => {
  const app = read('web/src/app.ts');
  assert.match(app, /name:'conflict_free_attestation',required:true/);
  assert.match(app, /conflict_free_attestation:data\.has\('conflict_free_attestation'\)/);
  assert.match(app, /no personal, family, financial or other conflict of interest/);
});
