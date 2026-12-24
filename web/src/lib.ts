// Pure helpers with no browser dependencies, so they can be unit tested.

export const MESSAGES: Record<string, string> = {
  not_signed_in: 'Please sign in again.',
  email_not_verified: 'Verify your email address first, then sign in again.',
  already_registered: 'You are already registered.',
  not_registered: 'This needs an active registration.',
  not_allowed: 'This account cannot register. Contact support.',
  registration_closed: 'Registration is not open.',
  terms_outdated: 'The terms have changed. Reload the page and review them.',
  invalid_name: 'Use 2 to 60 characters (team names up to 40), with no links or < > symbols.',
  invalid_country: 'The country name is too long.',
  invalid_track: 'Choose a track from the list.',
  invalid_team_preference: 'Choose how you would like to take part.',
  already_in_team: 'You are already in a team.',
  withdraw_solo_entry_first: 'Withdraw your individual entry before joining or creating a team.',
  team_name_taken: 'That team name is taken.',
  teams_locked: 'Teams are locked because submissions have closed.',
  not_team_owner: 'Only the team owner can do that.',
  invalid_email: 'Enter a valid email address.',
  cannot_invite_self: 'You are already on the team.',
  already_member: 'That person is already in your team.',
  already_invited: 'There is already a pending invitation for that address.',
  team_full: 'The team already has four members.',
  rate_limited: 'Too many attempts. Try again later.',
  invitation_not_found: 'That invitation is not available to you.',
  invitation_not_pending: 'That invitation is no longer open.',
  transfer_ownership_first: 'Make another member the owner before you leave.',
  use_leave_team: 'Use “Leave team” to remove yourself.',
  not_a_member: 'That person is not an active member of the team.',
  submissions_not_open: 'Entries open when the event starts on 2 January.',
  deadline_passed: 'The submission deadline has passed.',
  entry_locked: 'Organisers have withdrawn this entry, so it cannot be changed. Contact support.',
  stale_revision: 'A newer version was saved. Copy your changes, reload the page and apply them again.',
  field_too_long: 'One of the fields is too long.',
  invalid_url: 'Web addresses must be public https:// links.',
  submission_incomplete: 'To submit, fill in the title (3+ characters), summary, problem and solution (20+ each), track, repository and demonstration links.',
  no_submission: 'There is no entry to withdraw.',
  forbidden: 'You do not have permission to do that.',
  reason_required: 'Give a reason of at least five characters.',
  invalid_status: 'That status is not allowed.',
  not_found: 'Not found, or it cannot be changed.',
  invalid_announcement: 'Titles need 3 to 120 characters and messages 3 to 4000.',
  invalid_setting: 'That setting cannot be changed.',
  invalid_export: 'Unknown export.',
  otp_expired: 'That sign-in link has expired. Request a new one.',
};

/** Never shows raw server text to the person: unknown codes get a generic message. */
export const explain = (code: string): string =>
  Object.hasOwn(MESSAGES, code) ? MESSAGES[code]! : 'Something went wrong. Try again, or contact support.';

export const harare = (iso: string): string =>
  new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Harare', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit',
  }).format(new Date(iso)) + ' (UTC+2)';

/** CSV with a guard against spreadsheet formula injection. */
export function toCsv(rows: Record<string, unknown>[]): string {
  const first = rows[0];
  if (!first) return '';
  const keys = Object.keys(first);
  const cell = (v: unknown): string => {
    let s = v === null || v === undefined ? '' : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return `"${s.replaceAll('"', '""')}"`;
  };
  return [keys.map(cell), ...rows.map((r) => keys.map((k) => cell(r[k])))].map((r) => r.join(',')).join('\r\n');
}

/** Only https links are ever rendered as links. */
export const safeLink = (url: string): string | null => (/^https:\/\//i.test(url) ? url : null);
