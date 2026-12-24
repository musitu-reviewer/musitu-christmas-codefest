import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { statSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { gateway } from './gateway.mjs';
import { sql, q, window } from '../db/helpers.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = new URL('../..', import.meta.url);
const PORT = 8799;
const build = (env) => execFileSync(process.execPath, ['scripts/build.mjs'], { cwd: root, env: { ...process.env, ...env } });
const PAGES = ['index.html', 'rules.html', 'faq.html', 'privacy.html', 'terms.html', 'conduct.html', 'app.html', 'admin.html'];

let browser, server;
const problems = [];

before(async () => {
  window('building');
  build({ SUPABASE_URL: `http://127.0.0.1:${PORT}`, SUPABASE_ANON_KEY: 'test-anon' });
  server = await gateway(PORT);
  browser = await chromium.launch();
});
after(async () => { await browser?.close(); server?.close(); });

async function visitor(width = 1280) {
  const context = await browser.newContext({ viewport: { width, height: 800 } });
  const page = await context.newPage();
  page.on('pageerror', (e) => problems.push(e.message));
  // Expected PostgREST 400 responses are exercised by negative validation and
  // stale-revision tests. Track HTTP failures separately so only the specific
  // save_submission validation RPC is exempt; all other failed responses remain visible.
  page.on('response', (r) => {
    if (r.status() >= 400 && !/\/rest\/v1\/rpc\/save_submission(?:\?|$)/.test(r.url())) {
      problems.push(`HTTP ${r.status()} ${r.url()}`);
    }
  });
  page.on('console', (m) => {
    if (/Content Security Policy/i.test(m.text())) problems.push(m.text());
    else if (m.type() === 'error' && !/Failed to load resource: the server responded with a status of 400 \(Bad Request\)/.test(m.text())) {
      problems.push(m.text());
    }
  });
  page.on('dialog', (d) => d.accept(d.type() === 'prompt' ? 'Checked by organiser' : undefined));
  return page;
}

/** WCAG contrast of every visible piece of text, plus unlabelled controls and overflow. */
const audit = (page) => page.evaluate(() => {
  const rgb = (c) => c.match(/[\d.]+/g).map(Number);
  const lum = ([r, g, b]) => [r, g, b].map((v) => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
    .reduce((n, v, i) => n + v * [0.2126, 0.7152, 0.0722][i], 0);
  const background = (el) => {
    for (; el; el = el.parentElement) {
      const c = rgb(getComputedStyle(el).backgroundColor);
      if (c[3] !== 0) return c;
    }
    return [255, 255, 255];
  };
  const faint = [];
  for (const el of document.querySelectorAll('body *')) {
    const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (!own || el.closest('.sr, .skip, option') || !el.checkVisibility()) continue;
    const s = getComputedStyle(el);
    const [a, b] = [lum(rgb(s.color)), lum(background(el))].sort((x, y) => y - x);
    const ratio = (a + 0.05) / (b + 0.05);
    const large = parseFloat(s.fontSize) >= 24 || (parseFloat(s.fontSize) >= 18.66 && Number(s.fontWeight) >= 700);
    if (ratio < (large ? 3 : 4.5)) faint.push(`${el.tagName} "${el.textContent.trim().slice(0, 30)}" ${ratio.toFixed(2)}`);
  }
  return {
    faint,
    unlabelled: [...document.querySelectorAll('input, select, textarea')].filter((c) => !c.labels.length).map((c) => c.name),
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    h1: document.querySelectorAll('h1').length,
    lang: document.documentElement.lang,
    noAlt: document.querySelectorAll('img:not([alt])').length,
  };
});
const clean = { faint: [], unlabelled: [], overflow: 0, h1: 1, lang: 'en', noAlt: 0 };

test('every page fits small phones to desktops with readable text and working links', async () => {
  for (const width of [320, 768, 1280]) {
    const page = await visitor(width);
    for (const file of PAGES) {
      await page.goto(`${server.origin}/${file}`, { waitUntil: 'networkidle' });
      assert.deepEqual(await audit(page), clean, `${file} at ${width}px`);
      for (const href of await page.$$eval('a[href]', (as) => as.map((a) => a.getAttribute('href')))) {
        if (/^(mailto:|https:)/.test(href)) continue;
        const [target, anchor] = href.split('#');
        const html = readFileSync(new URL(`dist/${target || file}`, root), 'utf8');
        if (anchor) assert.ok(html.includes(`id="${anchor}"`), `${file}: ${href}`);
      }
    }
    await page.context().close();
  }
});

test('the skip link is the first thing a keyboard reaches', async () => {
  const page = await visitor();
  await page.goto(`${server.origin}/index.html`);
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Skip to content');
  await page.context().close();
});

test('the landing page needs no script and stays small', () => {
  assert.doesNotMatch(readFileSync(new URL('dist/index.html', root), 'utf8'), /<script/);
  const bytes = ['index.html', 'styles.css', 'favicon.svg'].reduce((n, f) => n + statSync(new URL(`dist/${f}`, root)).size, 0);
  console.log(`# landing page weight before compression: ${bytes} bytes`);
  assert.ok(bytes < 40_000, String(bytes));
});

async function signIn(email) {
  const page = await visitor(390);
  await page.goto(`${server.origin}/app.html`);
  await page.getByLabel('Email address').fill(email);
  await page.getByRole('button', { name: 'Email me a sign-in link' }).click();
  await page.getByText('Check your email').waitFor();
  await page.goto(server.link(email));
  return page;
}
const status = (page, text) => page.locator('#status').filter({ hasText: text }).waitFor();
async function register(page, name) {
  await page.getByLabel('Display name').fill(name);
  await page.getByLabel(/I agree to the/).check();
  await page.getByRole('button', { name: 'Register', exact: true }).click();
  await status(page, 'You are registered');
}

test('Google and GitHub sign-in complete the PKCE exchange', async () => {
  for (const [label, email] of [['Continue with Google', 'google-user@example.test'], ['Continue with GitHub', 'github-user@example.test']]) {
    const page = await visitor();
    await page.goto(`${server.origin}/app.html`);
    console.log('# auth page diagnostic', await page.evaluate(() => ({
      config: window.CODEFEST,
      app: document.querySelector('#app')?.textContent,
      scripts: [...document.scripts].map((s) => s.src || 'inline'),
    })), problems);
    await page.getByRole('button', { name: label }).click();
    await page.getByText(`Signed in as ${email}`).waitFor();
    assert.equal(new URL(page.url()).search, '', 'the code is removed from the address bar');
    await page.context().close();
  }
});

test('register, form a team, submit, and keep outsiders out', async () => {
  const ada = await signIn('ada@example.test');
  await register(ada, 'Ada');
  await ada.getByLabel('Team name').fill('Canopy');
  await ada.getByRole('button', { name: 'Create team' }).click();
  await status(ada, 'Team created');
  await ada.getByLabel('Invite by email').fill('ben@example.test');
  await ada.getByRole('button', { name: 'Send invitation' }).click();
  await status(ada, 'Invitation sent');

  const ben = await signIn('ben@example.test');
  await register(ben, 'Ben');
  await ben.getByRole('button', { name: 'Accept' }).click();
  await status(ben, 'You joined the team');

  const hostile = '<img src=x onerror="window.pwned=1">';
  await ada.getByLabel('Project title').fill(hostile);
  await ada.getByRole('button', { name: 'Submit project' }).click();
  await status(ada, 'To submit, fill in');
  assert.equal(await ada.getByLabel('Project title').inputValue(), hostile, 'typed work survives an error');
  await ada.getByLabel('Summary').fill('A ledger that helps farmers plan their sales.');
  await ada.getByLabel('Problem statement').fill('Farmers lose income because prices are unpredictable.');
  await ada.getByLabel('Solution description').fill('An agent forecasts prices and explains its confidence.');
  await ada.getByLabel('Challenge track').selectOption('ai-for-africa');
  await ada.getByLabel('Repository link').fill('https://github.com/example/harvest');
  await ada.getByLabel('Working demonstration link').fill('https://demo.example.org');
  await ada.getByRole('button', { name: 'Submit project' }).click();
  await status(ada, 'Project submitted (revision 1)');
  assert.deepEqual(await audit(ada), clean, 'signed-in dashboard');

  await ben.reload();
  assert.equal(await ben.getByLabel('Project title').inputValue(), hostile);
  assert.equal(await ben.evaluate(() => window.pwned), undefined);

  // Ben types, Ada saves, Ben's page refreshes: Ben's old text must not replace Ada's.
  await ben.getByLabel('Project title').fill('Ben unsaved title');
  await ada.getByLabel('Project title').fill('Ada newer title');
  await ada.getByRole('button', { name: 'Save draft' }).click();
  await status(ada, 'Saved (revision 2)');
  await ben.getByRole('button', { name: 'Save profile' }).click();
  await status(ben, 'Profile saved');
  assert.equal(await ben.getByLabel('Project title').inputValue(), 'Ben unsaved title');
  await ben.getByRole('button', { name: 'Save draft' }).click();
  await status(ben, 'A newer version was saved');

  const eve = await signIn('eve@example.test');
  await register(eve, 'Eve');
  const seen = await eve.locator('body').innerText();
  assert.doesNotMatch(seen, /Canopy|ben@example|harvest/);
  await eve.goto(`${server.origin}/admin.html`);
  await eve.getByText('This area is for organisers').waitFor();

  const org = await signIn('org@example.test');
  await register(org, 'Organiser');
  sql(`insert into public.user_roles select id, 'admin' from auth.users where email = ${q('org@example.test')}`);
  await org.goto(`${server.origin}/admin.html`);
  await org.getByText('Announcements', { exact: true }).click();
  await org.getByLabel('Title').fill('Kick-off');
  await org.getByLabel('Message').fill('We start on 2 January.');
  await org.getByRole('button', { name: 'Publish announcement' }).click();
  await status(org, 'Announcement published');
  await org.getByText('Participants', { exact: true }).click();
  await org.getByRole('button', { name: 'Disqualify Eve' }).click();
  await status(org, 'recorded in the audit log');
  for (const name of ['Overview', 'Teams', 'Submissions', 'Invitations', 'Event settings', 'Audit log']) {
    await org.getByText(name, { exact: true }).click();
  }
  await org.getByText('participant.disqualified').waitFor();
  await org.getByText('Export data', { exact: true }).click();
  const [download] = await Promise.all([org.waitForEvent('download'), org.getByRole('button', { name: 'Download participants' }).click()]);
  assert.equal(download.suggestedFilename(), 'codefest-participants.csv');
  assert.deepEqual(await audit(org), clean, 'organiser area');

  await ada.reload();
  await ada.getByText('We start on 2 January.').waitFor();
  await ada.getByRole('button', { name: 'Sign out' }).click();
  await ada.getByRole('button', { name: 'Continue with Google' }).waitFor();
  assert.equal(await ada.evaluate(() => localStorage.getItem('codefest.session')), null);
  assert.deepEqual(problems, []);
});

test('a site with no sign-in service says so and offers no fake form', async () => {
  build({ SUPABASE_URL: '', SUPABASE_ANON_KEY: '' });
  const page = await visitor();
  await page.goto(`${server.origin}/app.html`);
  await page.getByRole('heading', { name: 'Registration is not open yet' }).waitFor();
  assert.equal(await page.locator('#app input').count(), 0);
});
