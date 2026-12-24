// Organiser area. Every function called here checks the caller's role in the database.
import { configured, finishSignIn, rpc, select, session } from './client.ts';
import { act, button, field, form, h, options, say } from './dom.ts';
import { harare, safeLink, toCsv } from './lib.ts';

const root = document.getElementById('app')!;
const text = (f: FormData, k: string) => String(f.get(k) ?? '');

const table = (caption: string, head: string[], rows: (Node | string)[][]) =>
  h('div', { class: 'scroll', tabindex: 0, role: 'region', 'aria-label': caption }, h('table', {},
    h('caption', {}, caption),
    h('thead', {}, h('tr', {}, ...head.map((c) => h('th', { scope: 'col' }, c)))),
    h('tbody', {}, ...rows.map((r) => h('tr', {}, ...r.map((c) => h('td', {}, c)))))));

/** Asks for a reason, then calls an audited moderation function. */
const moderate = (label: string, fn: string, args: Record<string, unknown>, after: () => Promise<unknown>) =>
  button(label, async () => {
    const reason = prompt(`Reason for: ${label}`);
    if (reason === null) return;
    await rpc(fn, { ...args, p_reason: reason });
    await after();
    return 'Done and recorded in the audit log.';
  }, true);

function section(title: string, load: (body: HTMLElement) => Promise<void>) {
  const body = h('div', {});
  const details = h('details', { class: 'panel' }, h('summary', {}, title), body);
  details.addEventListener('toggle', () => { if (details.open) void act(null, () => load(body)); });
  return details;
}

async function overview(body: HTMLElement) {
  const o = await rpc('admin_overview');
  const { tracks, ...counts } = o;
  body.replaceChildren(
    table('Totals', ['Measure', 'Count'], Object.entries(counts).map(([k, v]) => [k.replaceAll('_', ' '), String(v)])),
    table('By track', ['Track', 'Participants', 'Submitted'], tracks.map((t: any) => [t.name, String(t.participants), String(t.submitted)])));
}

async function participants(body: HTMLElement) {
  const results = h('div', {});
  let query = { p_search: '', p_status: '', p_track: '', p_offset: 0 };
  const load = async () => {
    const rows: any[] = await rpc('admin_list_participants', query);
    results.replaceChildren(
      table(`Participants ${query.p_offset + 1} to ${query.p_offset + rows.length}`, ['Name', 'Email', 'Status', 'Track', 'Team', 'Action'], rows.map((p) => [
        p.display_name, p.email ?? 'Hidden', p.status, p.track ?? '', p.team ?? '',
        p.status === 'withdrawn' ? '' : h('div', {},
          p.status === 'registered'
            ? moderate(`Disqualify ${p.display_name}`, 'admin_set_participant_status', { p_user: p.user_id, p_status: 'disqualified' }, load)
            : moderate(`Reinstate ${p.display_name}`, 'admin_set_participant_status', { p_user: p.user_id, p_status: 'registered' }, load),
          p.team ? moderate(`Remove ${p.display_name} from team`, 'admin_remove_member', { p_user: p.user_id }, load) : null)])),
      h('div', { class: 'row' },
        button('Previous 50', async () => { query.p_offset = Math.max(0, query.p_offset - 50); await load(); }, true),
        button('Next 50', async () => { query.p_offset += 50; await load(); }, true)));
  };
  const tracks = await select<{ slug: string; name: string }>('tracks?select=slug,name&order=id');
  body.replaceChildren(form('Search', async (f) => {
    query = { p_search: text(f, 'q'), p_status: text(f, 'status'), p_track: text(f, 'track'), p_offset: 0 };
    await load();
  },
    field('Name or email', h('input', { name: 'q', type: 'search' })),
    field('Status', h('select', { name: 'status' }, ...options([['', 'Any'], ['registered', 'Registered'], ['withdrawn', 'Withdrawn'], ['disqualified', 'Disqualified']], ''))),
    field('Track', h('select', { name: 'track' }, ...options([['', 'Any'], ...tracks.map((t): [string, string] => [t.slug, t.name])], '')))), results);
  await load();
}

/** A list that the database returns 100 rows at a time. */
function paged(body: HTMLElement, fn: string, draw: (rows: any[], reload: () => Promise<void>) => Node) {
  let offset = 0;
  const load = async (): Promise<void> => {
    const rows: any[] = await rpc(fn, { p_offset: offset });
    body.replaceChildren(draw(rows, load), h('div', { class: 'row' },
      button('Previous 100', async () => { offset = Math.max(0, offset - 100); await load(); }, true),
      button('Next 100', async () => { offset += 100; await load(); }, true)));
  };
  return load();
}

const teams = (body: HTMLElement) => paged(body, 'admin_list_teams', (rows) =>
  table('Teams', ['ID', 'Name', 'Members', 'State'], rows.map((t) => [t.code, t.name,
    (t.members ?? []).map((m: any) => m.name + (m.is_owner ? ' (owner)' : '')).join(', '), t.disbanded ? 'Closed' : 'Open'])));

const invitations = (body: HTMLElement) => paged(body, 'admin_list_invitations', (rows) =>
  table('Invitations', ['Team', 'Email', 'Status', 'Expires'], rows.map((i) => [i.team, i.email, i.status, harare(i.expires_at)])));

const submissions = (body: HTMLElement) => paged(body, 'admin_list_submissions', (rows, reload) =>
  h('div', {}, ...(rows.length ? rows.map((s) => h('article', {},
    h('h3', {}, s.title || '(untitled)'),
    h('p', {}, `${s.entrant} · ${s.track ?? 'no track'} · ${s.status}${s.is_late ? ' · late' : ''} · revision ${s.revision}`),
    h('details', {}, h('summary', {}, 'Read entry'),
      h('p', {}, s.summary), h('p', {}, h('strong', {}, 'Problem: '), s.problem), h('p', {}, h('strong', {}, 'Solution: '), s.solution),
      h('ul', {}, ...[s.repo_url, s.demo_url, s.video_url].map(safeLink).filter(Boolean).map((u) =>
        h('li', {}, h('a', { href: u, rel: 'noopener noreferrer', target: '_blank' }, u!))))),
    s.status === 'submitted' ? moderate(`Withdraw “${s.title}”`, 'admin_set_submission_status', { p_id: s.id, p_status: 'withdrawn' }, reload)
      : s.status === 'withdrawn' && s.submitted_at ? moderate(`Restore “${s.title}”`, 'admin_set_submission_status', { p_id: s.id, p_status: 'submitted' }, reload) : null))
    : [h('p', {}, 'No entries.')])));

async function announcements(body: HTMLElement) {
  body.replaceChildren(form('Publish announcement', async (f) => {
    const email = f.has('email');
    if (email && !confirm('Email every registered participant? This cannot be recalled.')) return;
    await rpc('admin_publish_announcement', { p_title: text(f, 'title'), p_body: text(f, 'body'), p_email: email });
    return 'Announcement published.';
  },
    field('Title', h('input', { name: 'title', required: true, minlength: 3, maxlength: 120 })),
    field('Message', h('textarea', { name: 'body', required: true, maxlength: 4000 })),
    h('label', { class: 'check' }, h('input', { type: 'checkbox', name: 'email' }), 'Also email all registered participants')));
}

async function settings(body: HTMLElement) {
  const current = (await select<Record<string, any>>('event_settings?select=*'))[0]!;
  const keys = ['registration_opens_at', 'registration_closes_at', 'event_opens_at', 'submissions_close_at', 'judging_ends_at', 'results_at', 'late_policy', 'late_until', 'invitation_ttl_hours', 'terms_version'];
  body.replaceChildren(
    h('p', {}, 'Dates use ISO format with the offset, for example 2027-01-09T23:59:59+02:00. Public pages take their dates from config/event.json and must be rebuilt to match.'),
    form('Save changes', async (f) => {
      const changes: Record<string, unknown> = {};
      for (const k of keys) {
        const value = text(f, k).trim();
        if (value !== String(current[k] ?? '')) changes[k] = value === '' ? null : value;
      }
      if (!Object.keys(changes).length) return 'Nothing changed.';
      await rpc('admin_update_settings', { p_changes: changes, p_reason: text(f, 'reason') });
      await settings(body);
      return 'Settings saved.';
    },
      ...keys.map((k) => field(k.replaceAll('_', ' '), k === 'late_policy'
        ? h('select', { name: k }, ...options([['reject', 'Reject late entries'], ['accept_flagged', 'Accept and flag until "late until"']], current[k]))
        : h('input', { name: k, value: current[k] ?? '' }))),
      field('Reason for the change', h('input', { name: 'reason', required: true, minlength: 5 }))));
}

async function exports_(body: HTMLElement) {
  const download = (kind: string) => button(`Download ${kind}`, async () => {
    const rows = await rpc('admin_export', { p_kind: kind });
    const url = URL.createObjectURL(new Blob([toCsv(rows)], { type: 'text/csv' }));
    h('a', { href: url, download: `codefest-${kind}.csv` }).click();
    URL.revokeObjectURL(url);
    return `${rows.length} rows exported. The export is recorded in the audit log.`;
  });
  body.replaceChildren(h('p', {}, 'Exports contain personal data. Store them securely and delete them when finished.'),
    h('div', { class: 'row' }, download('participants'), download('submissions')));
}

async function audit(body: HTMLElement) {
  const rows = await select<any>('audit_log?select=*&order=id.desc&limit=100');
  body.replaceChildren(table('Latest 100 actions', ['When', 'Action', 'Target', 'By', 'Detail'],
    rows.map((r) => [harare(r.at), r.action, r.target ?? '', r.actor ?? '', JSON.stringify(r.detail)])));
}

async function start() {
  if (!configured()) { say('The sign-in service has not been connected.'); return; }
  await act(null, async () => {
    await finishSignIn();
    const role = (await session()) ? (await rpc('get_my_dashboard')).role : null;
    if (!role) {
      root.replaceChildren(h('p', {}, 'This area is for organisers. ', h('a', { href: 'app.html' }, 'Go to your dashboard')));
      return;
    }
    const admin = role === 'admin';
    root.replaceChildren(...[
      section('Overview', overview), section('Participants', participants), section('Teams', teams),
      section('Submissions', submissions),
      admin && section('Invitations', invitations), admin && section('Announcements', announcements),
      admin && section('Event settings', settings), admin && section('Export data', exports_), admin && section('Audit log', audit),
    ].filter(Boolean) as HTMLElement[]);
  });
}

void start();
