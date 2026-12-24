// Participant dashboard. All permissions are enforced by the database; this only presents them.
import { configured, finishSignIn, rpc, select, sendSignInLink, session, signInWith, signOut } from './client.ts';
import { button, field, form, h, options, say, act } from './dom.ts';
import { harare, safeLink } from './lib.ts';

const root = document.getElementById('app')!;
const SUPPORT = 'support@mftintelligence.com';
let tracks: [string, string][] = [];
// Unsaved entry text survives re-rendering after other actions. It keeps the revision it was
// typed against, so that saving it cannot silently overwrite a teammate's newer version.
let draft: { entry: string; revision: number; values: Record<string, string> } | null = null;

const panel = (title: string, ...children: (Node | string | null | false)[]) =>
  h('section', { class: 'panel' }, h('h2', {}, title), ...children.filter(Boolean) as (Node | string)[]);
const text = (f: FormData, k: string) => String(f.get(k) ?? '');

async function run(call: Promise<unknown>, done: string): Promise<string> {
  await call;
  await refresh();
  return done;
}

function signedOut() {
  root.replaceChildren(
    panel('Sign in or register',
      h('p', {}, 'New here? Signing in creates your account; you then complete your registration.'),
      h('div', { class: 'row' },
        button('Continue with Google', () => signInWith('google')),
        button('Continue with GitHub', () => signInWith('github'))),
      form('Email me a sign-in link', async (f) => {
        await sendSignInLink(text(f, 'email').trim());
        return 'Check your email, and open the link in this same browser.';
      }, field('Email address', h('input', { type: 'email', name: 'email', required: true, autocomplete: 'email' }),
        'Also use this if you have lost access to your account.'))));
}

function profileFields(p: any) {
  return [
    field('Display name', h('input', { name: 'name', required: true, minlength: 2, maxlength: 60, autocomplete: 'name', value: p?.display_name ?? '' }), 'Shown to teammates and organisers.'),
    field('Country (optional)', h('input', { name: 'country', maxlength: 60, autocomplete: 'country-name', value: p?.country ?? '' }), 'Helps us understand international participation.'),
    field('How would you like to take part?', h('select', { name: 'preference' },
      ...options([['undecided', 'Not sure yet'], ['solo', 'On my own'], ['form', 'Form a team'], ['join', 'Join a team']], p?.team_preference ?? 'undecided')), 'Used for planning. You can change it.'),
    field('Track preference', h('select', { name: 'track' }, ...options([['', 'Not sure yet'], ...tracks], p?.track ?? '')), 'Used for planning. Your entry sets its own track.'),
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
    form('Register', (f) => run(rpc('register', { ...profileArgs(f), p_terms_version: d.settings.terms_version }), 'You are registered. A confirmation email is on its way.'),
      ...profileFields(d.profile),
      h('label', { class: 'check' }, h('input', { type: 'checkbox', required: true, name: 'terms' }),
        h('span', {}, 'I agree to the ', h('a', { href: 'terms.html', target: '_blank' }, 'terms'), ', ',
          h('a', { href: 'conduct.html', target: '_blank' }, 'code of conduct'), ' and ',
          h('a', { href: 'privacy.html', target: '_blank' }, 'privacy policy'), '.'))));
}

function invitations(d: any) {
  if (!d.invitations.length) return null;
  return panel('Invitations', h('ul', {}, ...d.invitations.map((i: any) =>
    h('li', {}, `Join “${i.team}” (expires ${harare(i.expires_at)})`,
      h('div', { class: 'row' },
        button('Accept', async () => {
          const result = await rpc('respond_invitation', { p_id: i.id, p_accept: true });
          await refresh();
          return result === 'expired' ? 'That invitation has expired. Ask for a new one.' : 'You joined the team.';
        }),
        button('Decline', () => run(rpc('respond_invitation', { p_id: i.id, p_accept: false }), 'Invitation declined.'), true))))));
}

function team(d: any) {
  const t = d.team;
  if (!t) {
    return panel('Team', h('p', {}, 'You are entering on your own. To work with others, create a team or ask an owner to invite ' + d.email + '.'),
      form('Create team', (f) => run(rpc('create_team', { p_name: text(f, 'team') }), 'Team created.'),
        field('Team name', h('input', { name: 'team', required: true, minlength: 2, maxlength: 40 }))));
  }
  return panel(`Team: ${t.name}`,
    h('p', {}, `Team ID ${t.code}. ${t.members.length} of 4 members.`),
    h('ul', {}, ...t.members.map((m: any) => h('li', {},
      `${m.name}${m.is_owner ? ' (owner)' : ''}${m.is_you ? ' (you)' : ''}`,
      t.is_owner && !m.is_you && h('div', { class: 'row' },
        button(`Make ${m.name} owner`, async () => confirm(`Make ${m.name} the team owner?`) ? run(rpc('transfer_ownership', { p_user: m.user_id }), 'Ownership transferred.') : undefined, true),
        button(`Remove ${m.name}`, async () => confirm(`Remove ${m.name} from the team?`) ? run(rpc('remove_member', { p_user: m.user_id }), 'Member removed.') : undefined, true))))),
    t.is_owner && t.invitations.length ? h('div', {}, h('h3', {}, 'Pending invitations'), h('ul', {}, ...t.invitations.map((i: any) =>
      h('li', {}, `${i.email}, expires ${harare(i.expires_at)} `,
        button(`Cancel invitation to ${i.email}`, () => run(rpc('revoke_invitation', { p_id: i.id }), 'Invitation cancelled.'), true))))) : null,
    t.is_owner && t.members.length < 4 ? form('Send invitation', (f) => run(rpc('invite_member', { p_email: text(f, 'email') }), 'Invitation sent.'),
      field('Invite by email', h('input', { type: 'email', name: 'email', required: true }), 'They must sign in with this address.')) : null,
    h('div', { class: 'row' }, button('Leave team', async () => confirm('Leave this team?') ? run(rpc('leave_team'), 'You left the team.') : undefined, true)));
}

function entry(d: any) {
  const s = d.submission;
  const key: string = d.team?.id ?? 'solo';
  if (draft && draft.entry !== key) draft = null;
  const v = (k: string) => draft?.values[k] ?? String(s?.[k] ?? '');
  const input = (k: string, attrs: Record<string, unknown> = {}) => h('input', { name: k, value: v(k), ...attrs });
  const area = (k: string, max: number) => h('textarea', { name: k, maxlength: max }, v(k));
  const status = !s ? 'Not started' : s.status === 'submitted'
    ? `Submitted ${harare(s.submitted_at)}${s.is_late ? ', late' : ''} (revision ${s.revision})`
    : `${s.status === 'draft' ? 'Draft, not yet submitted' : s.locked ? 'Withdrawn by organisers; contact support' : 'Withdrawn'} (revision ${s.revision})`;
  let revision: number = draft?.revision ?? s?.revision ?? 0;

  const f = form('Submit project', async (data, by) => {
    const submit = by.value !== 'draft';
    revision = await rpc('save_submission', {
      p_title: text(data, 'title'), p_summary: text(data, 'summary'), p_problem: text(data, 'problem'),
      p_solution: text(data, 'solution'), p_track: text(data, 'track'), p_repo_url: text(data, 'repo_url'),
      p_demo_url: text(data, 'demo_url'), p_video_url: text(data, 'video_url'), p_submit: submit, p_revision: revision,
    });
    draft = null;
    await refresh();
    return submit ? `Project submitted (revision ${revision}). A confirmation email is on its way.` : `Saved (revision ${revision}).`;
  },
    field('Project title', input('title', { maxlength: 100 })),
    field('Summary', area('summary', 500), 'One or two sentences, at least 20 characters.'),
    field('Problem statement', area('problem', 2000)),
    field('Solution description', area('solution', 5000)),
    field('Challenge track', h('select', { name: 'track' }, ...options([['', 'Choose a track'], ...tracks], v('track')))),
    field('Repository link', input('repo_url', { type: 'url' }), 'An https:// link judges can open.'),
    field('Working demonstration link', input('demo_url', { type: 'url' })),
    field('Video or supporting material (optional)', input('video_url', { type: 'url' })));
  f.addEventListener('input', () => {
    draft = { entry: key, revision, values: Object.fromEntries([...new FormData(f)].map(([k, x]) => [k, String(x)])) };
  });
  f.lastElementChild!.prepend(h('button', { type: 'submit', class: 'quiet', value: 'draft' }, 'Save draft'));

  const links = s ? [s.repo_url, s.demo_url, s.video_url].map(safeLink).filter(Boolean) as string[] : [];
  return panel(d.team ? 'Team project' : 'Your project',
    h('p', {}, h('strong', {}, 'Status: '), status),
    links.length ? h('p', {}, 'Saved links: ', ...links.flatMap((u) => [h('a', { href: u, rel: 'noopener noreferrer', target: '_blank' }, u), ' '])) : null,
    f,
    s && s.status !== 'withdrawn' ? h('div', { class: 'row' }, button('Withdraw entry', async () => {
      if (!confirm('Withdraw this entry?')) return;
      draft = null;
      return run(rpc('withdraw_submission'), 'Entry withdrawn.');
    }, true)) : null);
}

function render(d: any) {
  const leave = h('div', { class: 'row' }, button('Sign out', async () => { await signOut(); draft = null; signedOut(); return 'Signed out.'; }, true));
  if (!d.profile || d.profile.status === 'withdrawn') {
    root.replaceChildren(...[invitations(d), registration(d), leave].filter((x) => x !== null));
    return;
  }
  if (d.profile.status === 'disqualified') {
    root.replaceChildren(panel('Registration status', h('p', {}, `Your registration is disqualified. Contact ${SUPPORT}.`)), leave);
    return;
  }
  const s = d.settings;
  root.replaceChildren(...[
    panel('Registration status', h('p', {}, `Registered as ${d.profile.display_name} (${d.email}).`),
      d.role ? h('p', {}, h('a', { href: 'admin.html' }, 'Open the organiser area')) : null),
    panel('Announcements', d.announcements.length
      ? h('ul', {}, ...d.announcements.map((a: any) => h('li', {}, h('strong', {}, a.title), ` (${harare(a.published_at)})`, h('p', {}, a.body))))
      : h('p', {}, 'No announcements yet.')),
    panel('Programme and deadlines', h('ul', {},
      h('li', {}, `Event opens: ${harare(s.event_opens_at)}`),
      h('li', {}, `Submissions close: ${harare(s.submissions_close_at)}`),
      h('li', {}, `Results: ${harare(s.results_at)}`))),
    invitations(d), team(d), entry(d),
    panel('Profile', form('Save profile', (f) => run(rpc('update_profile', profileArgs(f)), 'Profile saved.'), ...profileFields(d.profile))),
    panel('Help and withdrawal', h('p', {}, 'Support: ', h('a', { href: `mailto:${SUPPORT}` }, SUPPORT), '. ', h('a', { href: 'faq.html' }, 'Read the FAQ')),
      h('div', { class: 'row' }, button('Withdraw my registration', async () => {
        if (!confirm('Withdraw from the event? You will leave your team and your individual entry will be withdrawn.')) return;
        draft = null;
        return run(rpc('withdraw_registration'), 'Your registration is withdrawn.');
      }, true))),
    leave,
  ].filter((x) => x !== null));
}

async function refresh() {
  render(await rpc('get_my_dashboard'));
}

async function start() {
  if (!configured()) {
    root.replaceChildren(panel('Registration is not open yet',
      h('p', {}, `The sign-in service has not been connected. Email ${SUPPORT} with any questions.`)));
    return;
  }
  say('Loading…');
  await act(null, async () => {
    try { await finishSignIn(); } catch (e) { signedOut(); throw e; }
    if (!(await session())) { signedOut(); say(''); return; }
    tracks = (await select<{ slug: string; name: string }>('tracks?select=slug,name&order=id')).map((t) => [t.slug, t.name]);
    await refresh();
    say('');
  });
}

void start();
