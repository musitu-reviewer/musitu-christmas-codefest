// Pure helpers with no browser dependencies, so they can be unit tested.

export const MESSAGES: Record<string, string> = {
  not_signed_in: 'Please sign in again.',
  email_not_verified: 'Verify your email address first, then sign in again.',
  already_registered: 'You are already registered.',
  not_registered: 'This needs an active registration.',
  not_allowed: 'This account cannot register. Contact support.',
  registration_closed: 'Registration is not open.',
  terms_outdated: 'The terms have changed. Reload the page and review them.',
  age_attestation_required: 'Confirm that you are at least 18 years old to register.',
  invalid_name: 'Use 2 to 60 characters, with no links, web addresses or < > symbols.',
  invalid_country: 'The country name is too long.',
  invalid_track: 'Choose a track from the list.',
  invalid_team_preference: 'Choose how you would like to take part.',
  track_locked: 'The track preference cannot change after submissions close.',
  rate_limited: 'Too many attempts. Try again later.',
  access_denied: 'Sign-in was cancelled.',
  other_browser: 'Finish signing in using the same browser you started in.',
};

/** Never shows raw server text to the person: unknown codes get a generic message. */
export const explain = (code: string): string =>
  Object.hasOwn(MESSAGES, code) ? MESSAGES[code]! : 'Something went wrong. Try again, or contact support.';

export const harare = (iso: string): string =>
  new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Harare', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit',
  }).format(new Date(iso)) + ' (UTC+2)';
