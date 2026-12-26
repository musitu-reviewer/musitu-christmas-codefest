import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { statSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { AxeBuilder } from '@axe-core/playwright';
import { gateway } from './gateway.mjs';
import { sql, window } from '../db/helpers.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = new URL('../..', import.meta.url);
const PORT = 8799;
const build = (env) => execFileSync(process.execPath, ['scripts/build.mjs'], { cwd: root, env: { ...process.env, ...env } });
const PAGES = ['404.html', 'index.html', 'rules.html', 'faq.html', 'privacy.html', 'terms.html', 'conduct.html', 'app.html'];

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
  page.on('console', (m) => { if (/Content Security Policy/i.test(m.text())) problems.push(m.text()); });
  page.on('dialog', (d) => d.accept());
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

/** Automated WCAG 2.x A/AA rules. Automation cannot replace a screen-reader check. */
const axe = async (page) => (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze())
  .violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(', ')}`);

test('axe finds no WCAG A or AA violations on any page', async () => {
  const page = await visitor(390);
  for (const file of PAGES) {
    await page.goto(`${server.origin}/${file}`, { waitUntil: 'networkidle' });
    assert.deepEqual(await axe(page), [], file);
  }
  await page.context().close();
});


test('approved age, final terms, rules, code of conduct and privacy notice are published', async () => {
  const page = await visitor(390);
  await page.goto(`${server.origin}/index.html`);
  await page.getByText('Adults aged 18 or older may register independently. Young people aged 13–17 may participate only after an individual parent or legal guardian completes verified consent and the participant provides their own assent. Children under 13 are not eligible for this event.').waitFor();
  await page.getByText('International participation is allowed wherever lawful.').waitFor();

  await page.goto(`${server.origin}/terms.html`);
  await page.getByRole('heading', { name: '16. Effective date and changes' }).waitFor();
  assert.equal(await page.locator('#main h2').count(), 16, 'all approved Terms sections are present');
  await page.getByText('Draft.', { exact: true }).waitFor({ state: 'detached' });

  await page.goto(`${server.origin}/rules.html`);
  await page.getByRole('heading', { name: 'Rules and judging' }).waitFor();
  assert.deepEqual(await page.locator('#main h2').allTextContents(), ['Entering', 'Submitting', 'Judging and results']);
  await page.getByText('Draft.', { exact: true }).waitFor({ state: 'detached' });

  await page.goto(`${server.origin}/conduct.html`);
  await page.getByRole('heading', { name: 'Code of conduct' }).waitFor();
  assert.equal(await page.locator('#main ul li').count(), 4, 'all four approved conduct requirements are present');
  await page.getByText('No harassment, discrimination, threats or unwanted contact.').waitFor();
  await page.getByText('Draft.', { exact: true }).waitFor({ state: 'detached' });

  await page.goto(`${server.origin}/privacy.html`);
  await page.getByText('Ordinary participant records will be deleted or irreversibly anonymised by 12 July 2027.').waitFor();
  await page.getByText('Last updated: 26 December 2026').waitFor();
  await page.getByText('Draft.').waitFor({ state: 'detached' });
  await page.context().close();
});


test('guardian email link requires the guardian to affirm consent themselves', async () => {
  const page = await visitor(390);
  await page.goto(`${server.origin}/app.html?guardian_token=${'a'.repeat(64)}`);
  await page.getByRole('heading', { name: 'Parent or legal guardian consent' }).waitFor();
  await page.getByLabel('I am this participant’s parent or legal guardian and have authority to give this consent.').waitFor();
  await page.getByLabel('I consent to this young person taking part in MUSITU Christmas Codefest.').waitFor();
  await page.getByLabel('I have read and acknowledge the children’s privacy notice.').waitFor();
  await page.getByRole('link', { name: 'children’s privacy notice' }).waitFor();
  for (const label of ['Photographs', 'Video', 'Promotional use']) assert.equal(await page.getByLabel(label).isChecked(), false);
  await page.getByRole('button', { name: 'Confirm guardian consent' }).waitFor();
  await page.context().close();
});

test('guardian withdrawal link requires an explicit confirmation', async () => {
  const page = await visitor(390);
  await page.goto(`${server.origin}/app.html?guardian_withdrawal_token=${'b'.repeat(64)}`);
  await page.getByRole('heading', { name: 'Withdraw guardian consent' }).waitFor();
  assert.equal(await page.getByLabel('I confirm that I want to withdraw this guardian consent.').isChecked(), false);
  await page.getByRole('button', { name: 'Confirm withdrawal' }).waitFor();
  await page.context().close();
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

async function signIn(provider, width = 390, dob = '2000-01-01', expectedRoute = 'adult') {
  const page = await visitor(width);
  await page.goto(`${server.origin}/app.html`);
  await page.getByRole('button', { name: `Continue with ${provider}` }).click();
  await Promise.any([
    page.getByLabel('Date of birth').waitFor({ timeout: 10000 }),
    page.getByText(/Registered as/).waitFor({ timeout: 10000 }),
    page.getByText('Registration is not open at the moment.').waitFor({ timeout: 10000 }),
  ]);
  if (await page.getByLabel('Date of birth').count()) {
    await page.getByLabel('Date of birth').fill(dob);
    await page.getByRole('button', { name: 'Continue' }).click();
    if (expectedRoute === 'minor') await page.getByLabel('Guardian full name').waitFor();
    else if (expectedRoute === 'adult-closed') await page.locator('#status').filter({ hasText: 'Adult registration is not available.' }).waitFor();
    else if (expectedRoute === 'under13') await page.locator('#status').filter({ hasText: /under 13/ }).waitFor();
    else await page.getByLabel('Display name').waitFor();
  }
  return page;
}
const status = (page, text) => page.locator('#status').filter({ hasText: text }).waitFor();
async function register(page, name) {
  await page.getByLabel('Display name').fill(name);
  await page.getByLabel('I confirm the date of birth above is accurate and that I am at least 18.').check();
  await page.getByLabel(/I agree to the/).check();
  await page.getByRole('button', { name: 'Register', exact: true }).click();
  await status(page, 'You are registered');
}
const profiles = () => sql('select count(*) from public.profiles');

test('Google and GitHub sign-in complete the PKCE exchange', async () => {
  for (const provider of ['Google', 'GitHub']) {
    const page = await signIn(provider);
    assert.equal(new URL(page.url()).search, '', 'the code is removed from the address bar');
    await page.context().close();
  }
});

test('a cancelled sign-in is explained and can be retried', async () => {
  const page = await visitor();
  await page.goto(`${server.origin}/app.html?error=access_denied`);
  await status(page, 'Sign-in was cancelled.');
  await page.getByRole('button', { name: 'Continue with Google' }).waitFor();
  await page.context().close();
});

test('register, edit, withdraw and return, without seeing anyone else', async () => {
  const ada = await signIn('Google');
  await ada.getByLabel('Display name').fill('see www.bad');
  await ada.getByLabel(/I agree to the/).check();
  const ageAttestation = ada.getByLabel('I confirm the date of birth above is accurate and that I am at least 18.');
  assert.equal(await ageAttestation.evaluate((el) => el.required), true);
  assert.equal(await ageAttestation.evaluate((el) => el.checked), false);
  await ageAttestation.check();
  await ada.getByRole('button', { name: 'Register', exact: true }).click();
  await status(ada, 'no links, web addresses');
  assert.equal(await ada.getByLabel('Display name').inputValue(), 'see www.bad', 'typed text survives an error');

  const hostile = '<img src=x onerror="window.pwned=1">';
  await ada.getByLabel('Display name').fill(hostile);
  await ada.getByRole('button', { name: 'Register', exact: true }).click();
  await status(ada, 'no links, web addresses');
  assert.equal(await ada.evaluate(() => window.pwned), undefined);

  await register(ada, 'Ada Moyo');
  await ada.getByText('Registered as Ada Moyo').waitFor();
  await ada.getByText('Team tools and project submission are not open yet.').waitFor();
  assert.deepEqual(await audit(ada), clean, 'signed-in dashboard');
  assert.deepEqual(await axe(ada), [], 'signed-in dashboard');

  await ada.getByLabel('Track preference').selectOption('ai-for-africa');
  await ada.getByLabel('Country (optional)').fill('Zimbabwe');
  await ada.getByRole('button', { name: 'Save profile' }).click();
  await status(ada, 'Profile saved');
  await ada.reload();
  await ada.getByText('Registered as Ada Moyo').waitFor();
  assert.equal(await ada.getByLabel('Track preference').inputValue(), 'ai-for-africa');
  assert.equal(await ada.getByLabel('Country (optional)').inputValue(), 'Zimbabwe');

  const eve = await signIn('GitHub');
  await register(eve, 'Eve');
  assert.doesNotMatch(await eve.locator('body').innerText(), /Ada Moyo|google-user|Zimbabwe/);

  const before = profiles();
  await ada.getByRole('button', { name: 'Sign out' }).click();
  await ada.getByRole('button', { name: 'Continue with Google' }).waitFor();
  assert.equal(await ada.evaluate(() => localStorage.getItem('codefest.session')), null);
  await ada.getByRole('button', { name: 'Continue with Google' }).click();
  await ada.getByText('Registered as Ada Moyo').waitFor();
  assert.equal(profiles(), before, 'signing in again reaches the same registration');

  await ada.getByRole('button', { name: 'Withdraw my registration' }).click();
  await status(ada, 'Your registration is withdrawn');
  await ada.getByText('Your earlier registration was withdrawn.').waitFor();
  await ada.getByLabel('Date of birth').fill('2000-01-01');
  await ada.getByRole('button', { name: 'Continue' }).click();
  await ada.getByLabel('Display name').waitFor();
  await register(ada, 'Ada Moyo');
  assert.equal(profiles(), before);
  assert.deepEqual(problems, []);
});

test('signing out ends the session on this device even if the server fails', async () => {
  const page = await signIn('Google');
  await page.route('**/auth/v1/logout**', (route) => route.abort());
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.getByRole('button', { name: 'Continue with Google' }).waitFor();
  assert.equal(await page.evaluate(() => localStorage.getItem('codefest.session')), null);
  await page.reload();
  await page.getByRole('button', { name: 'Continue with Google' }).waitFor();
  await page.context().close();
});

test('a dashboard that cannot load still offers retry and sign out', async () => {
  const page = await signIn('GitHub');
  await page.route('**/rest/v1/rpc/get_my_dashboard', (route) => route.abort());
  await page.reload();
  await page.getByRole('button', { name: 'Try again' }).waitFor();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.getByRole('button', { name: 'Continue with GitHub' }).waitFor();
  await page.context().close();
});

test('while registration is closed the site says so and offers no form', async () => {
  // Start from nobody registered, then close.
  sql('delete from public.profiles; update public.event_settings set registration_open = false');
  const visiting = await visitor();
  await visiting.goto(`${server.origin}/app.html`);
  await visiting.getByText('Registration is not open at the moment.').waitFor();
  const page = await visitor();
  await page.goto(`${server.origin}/app.html`);
  await page.getByRole('button', { name: 'Continue with Google' }).click();
  await page.getByText('Signed in as google-user@example.test').waitFor();
  assert.equal(await page.locator('#app input').count(), 0);
  window('building');
  await visiting.context().close();
  await page.context().close();
});


test('guardian request staging switch exposes only the minor request route while registration stays closed', async () => {
  const prior = JSON.parse(sql('select row_to_json(e) from public.event_settings e where id=true'));
  try {
    sql('delete from public.profiles; update public.event_settings set registration_open=false, guardian_consent_requests_open=false');
    const closed = await signIn('Google');
    await closed.getByText('Registration is not open at the moment.').waitFor();
    assert.equal(await closed.locator('#app input').count(), 0);
    await closed.context().close();

    sql('update public.event_settings set guardian_consent_requests_open=true where id=true');
    const minor = await signIn('Google', 390, '2010-05-12', 'minor');
    await minor.getByRole('heading', { name: 'Parent or legal guardian consent' }).waitFor();
    await minor.getByLabel('Guardian full name').waitFor();
    await minor.getByLabel('Guardian email').waitFor();
    await minor.context().close();

    const adult = await signIn('GitHub', 390, '2000-01-01', 'adult-closed');
    await status(adult, 'Adult registration is not available.');
    assert.equal(await adult.getByRole('heading', { name: 'Adult registration' }).count(), 0);
    assert.equal(await adult.getByLabel('Display name').count(), 0);
    await adult.context().close();

    const under13 = await signIn('Google', 390, '2015-01-01', 'under13');
    await status(under13, 'under 13');
    assert.equal(await under13.getByRole('heading', { name: 'Parent or legal guardian consent' }).count(), 0);
    await under13.context().close();

    const verified = await visitor(390);
    await verified.route('**/rest/v1/rpc/get_my_dashboard', route => route.fulfill({
      status: 200, contentType: 'application/json',
      body: JSON.stringify({
        email: 'verified-minor@example.test', profile: null, registration_open: false,
        guardian_consent_status: 'guardian_consent_verified',
        settings: { guardian_consent_requests_open: true, terms_version: 'test', participant_assent_version: 'test' },
      }),
    }));
    await verified.goto(`${server.origin}/app.html`);
    await verified.getByRole('button', { name: 'Continue with GitHub' }).click();
    await verified.getByText('Your guardian consent remains recorded; participant registration is not open yet.').waitFor();
    assert.equal(await verified.locator('#app input').count(), 0);
    await verified.context().close();
  } finally {
    sql(`update public.event_settings set registration_open=${prior.registration_open}, guardian_consent_requests_open=false, registration_opens_at='${prior.registration_opens_at}', registration_closes_at='${prior.registration_closes_at}' where id=true`);
    window('building');
  }
});

test('new-style publishable keys are never sent as bearer tokens', async () => {
  build({ SUPABASE_URL: `http://127.0.0.1:${PORT}`, SUPABASE_ANON_KEY: 'sb_publishable_test' });
  const page = await visitor();
  const request = page.waitForRequest('**/rest/v1/event_settings**');
  await page.goto(`${server.origin}/app.html`);
  const headers = await (await request).allHeaders();
  assert.equal(headers.apikey, 'sb_publishable_test');
  assert.equal(headers.authorization, undefined);
  await page.context().close();
});

test('a site with no sign-in service says so and offers no fake form', async () => {
  build({ SUPABASE_URL: '', SUPABASE_ANON_KEY: '' });
  const page = await visitor();
  await page.goto(`${server.origin}/app.html`);
  await page.getByRole('heading', { name: 'Registration is not open yet' }).waitFor();
  assert.equal(await page.locator('#app input').count(), 0);
});
