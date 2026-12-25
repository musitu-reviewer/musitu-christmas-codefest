// Participant dashboard. All permissions are enforced by the database; this only presents them.
import { configured, finishSignIn, rpc, select, session, signInWith, signOut, timesConfirmed } from './client.ts';
import { button, field, form, h, options, say, act } from './dom.ts';
import { harare } from './lib.ts';

const root = document.getElementById('app')!;
const SUPPORT = 'support@mftintelligence.com';
let tracks: [string, string][] = [];

const panel = (title: string, ...children: (Node | string | null | false)[]) =>
  h('section', { class: 'panel' }, h('h2', {}, title), ...children.filter(Boolean) as (Node | string)[]);
const text = (f: FormData, k: string) => String(f.get(k) ?? '');
const support = () => h('a', { href: `mailto:${SUPPORT}` }, SUPPORT);

async function run(call: Promise<unknown>, done: string): Promise<string> {
  await call;
  await refresh();
  return done;
}

const CLOSED = 'Registration is not open at the moment.';
let open = true;

function signedOut() {
  root.replaceChildren(
    panel('Sign in or register',
      !open && h('p', {}, h('strong', {}, CLOSED), ' If you have already registered, sign in below.'),
      h('p', {}, 'New here? Signing in creates your account; you then complete your registration.'),
      h('div', { class: 'row' },
        button('Continue with Google', () => signInWith('google')),
        button('Continue with GitHub', () => signInWith('github'))),
      h('p', {}, 'Trouble signing in? Recover your Google or GitHub account with that provider, or email ', support(), '.')));
}

function profileFields(p: any) {
  return [
    field('Display name', h('input', { name: 'name', required: true, minlength: 2, maxlength: 60, autocomplete: 'name', value: p?.display_name ?? '' }), 'How you appear to the organisers and, later, to teammates.'),
    field('Country (optional)', h('input', { name: 'country', maxlength: 60, autocomplete: 'country-name', value: p?.country ?? '' }), 'Helps us understand international participation.'),
    field('How would you like to take part?', h('select', { name: 'preference' },
      ...options([['undecided', 'Not sure yet'], ['solo', 'On my own'], ['form', 'Form a team'], ['join', 'Join a team']], p?.team_preference ?? 'undecided')), 'Used for planning. You can change it.'),
    field('Track preference', h('select', { name: 'track' }, ...options([['', 'Not sure yet'], ...tracks], p?.track ?? '')), 'Used for planning.'),
    h('label', { class: 'check' }, h('input', { type: 'checkbox', name: 'kiro', checked: Boolean(p?.kiro_interest) }),
      'I would like to hear about Kiro (optional; it never affects eligibility or judging)'),
  ];
}
const profileArgs = (f: FormData) => ({
  p_display_name: text(f, 'name'), p_country: text(f, 'country'), p_team_preference: text(f, 'preference'),
  p_track: text(f, 'track'), p_kiro: f.has('kiro'),
});

function registration(d: any) {
  return panel('Complete your registration',
    h('p', {}, `Signed in as ${d.email}.`),
    d.profile ? h('p', {}, 'Your earlier registration was withdrawn. You can register again while registration is open.') : null,
    form('Register', (f) => run(rpc('register', { ...profileArgs(f), p_age_attested: f.has('age'), p_terms_version: d.settings.terms_version }), 'You are registered.'),
      ...profileFields(d.profile),
      h('label', { class: 'check' }, h('input', { type: 'checkbox', required: true, name: 'age' }),
        h('span', {}, 'I confirm I am at least 18 years old on the date I register.')),
      h('label', { class: 'check' }, h('input', { type: 'checkbox', required: true, name: 'terms' }),
        h('span', {}, 'I agree to the ', h('a', { href: 'terms.html', target: '_blank' }, 'terms'), ', ',
          h('a', { href: 'conduct.html', target: '_blank' }, 'code of conduct'), ' and ',
          h('a', { href: 'privacy.html', target: '_blank' }, 'privacy policy'), '.'))));
}

const signOutRow = () => h('div', { class: 'row' }, button('Sign out', async () => { await signOut(); signedOut(); return 'Signed out.'; }, true));

function render(d: any) {
  const leave = signOutRow();
  if (!d.profile || d.profile.status === 'withdrawn') {
    root.replaceChildren(d.registration_open ? registration(d)
      : panel('Registration', h('p', {}, `Signed in as ${d.email}. ${CLOSED} Questions: `, support(), '.')), leave);
    return;
  }
  if (d.profile.status === 'disqualified') {
    root.replaceChildren(panel('Registration status', h('p', {}, 'Your registration is disqualified. Contact ', support(), '.')), leave);
    return;
  }
  const s = d.settings;
  root.replaceChildren(
    panel('Registration status', h('p', {}, `Registered as ${d.profile.display_name} (${d.email}).`)),
    panel('Teams and projects', h('p', {}, 'Team tools and project submission are not open yet.')),
    panel('Programme and deadlines',
      !timesConfirmed() && h('p', {}, 'Times of day are provisional until the organiser confirms them.'),
      h('ul', {},
      h('li', {}, `Event opens: ${harare(s.event_opens_at)}`),
      h('li', {}, `Submissions close: ${harare(s.submissions_close_at)}`),
      h('li', {}, `Results: ${harare(s.results_at)}`))),
    panel('Profile', form('Save profile', (f) => run(rpc('update_profile', profileArgs(f)), 'Profile saved.'), ...profileFields(d.profile))),
    panel('Help and withdrawal', h('p', {}, 'Support: ', support(), '. ', h('a', { href: 'faq.html' }, 'Read the FAQ')),
      h('div', { class: 'row' }, button('Withdraw my registration', async () => {
        if (!confirm('Withdraw from the event?')) return;
        return run(rpc('withdraw_registration'), 'Your registration is withdrawn.');
      }, true))),
    leave);
}

async function refresh() {
  render(await rpc('get_my_dashboard'));
}

async function start() {
  if (!configured()) {
    root.replaceChildren(panel('Registration is not open yet',
      h('p', {}, 'The sign-in service has not been connected. Email ', support(), ' with any questions.')));
    return;
  }
  say('Loading…');
  await act(null, async () => {
    try { await finishSignIn(); } catch (e) { signedOut(); throw e; }
    if (!(await session())) {
      signedOut();
      const [s] = await select('event_settings?select=registration_open,registration_opens_at,registration_closes_at');
      open = s.registration_open && Date.now() >= Date.parse(s.registration_opens_at) && Date.now() <= Date.parse(s.registration_closes_at);
      signedOut();
      say('');
      return;
    }
    try {
      tracks = (await select<{ slug: string; name: string }>('tracks?select=slug,name&order=id')).map((t) => [t.slug, t.name]);
      await refresh();
    } catch (e) {
      // Never leave a signed-in person with no way out.
      root.replaceChildren(panel('Your dashboard could not be loaded',
        h('div', { class: 'row' }, h('button', { type: 'button', onclick: () => location.reload() }, 'Try again'))), signOutRow());
      throw e;
    }
    say('');
  });
}

void start();
