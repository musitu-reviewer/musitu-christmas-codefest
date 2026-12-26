// Pure helpers with no browser dependencies, so they can be unit tested.

export const MESSAGES: Record<string, string> = {
  invalid_request: 'The request could not be processed. Check the details and try again.',
  date_of_birth_required: 'Enter the participant’s date of birth.',
  guardian_consent_not_required: 'This participant does not need the minor guardian-consent route.',
  invalid_guardian_contact: 'Enter valid, separate participant and guardian email addresses.',
  invalid_guardian_details: 'Check the guardian name and relationship.',
  guardian_consent_required: 'The guardian must affirm consent and acknowledge the privacy notice.',
  consent_documents_outdated: 'The consent documents have changed. Reload and review the latest versions.',
  invalid_verification_token: 'This verification link is invalid. Request a new link.',
  guardian_request_exists: 'A guardian consent request is already active for this participant.',
  verification_token_expired_or_used: 'This link has expired or has already been used. Request a new one.',
  guardian_request_not_pending: 'This request is no longer awaiting contact verification.',
  invalid_guardian_review: 'The review decision or supporting notes are incomplete.',
  reviewer_not_found: 'The assigned reviewer account could not be verified.',
  reviewer_conflict_of_interest: 'A reviewer cannot review a consent request for their own child.',
  reviewer_conflict_attestation_required: 'Confirm that you have no personal, family, financial or other conflict before reviewing this request.',
  guardian_verification_required: 'Independent guardian verification is still required.',
  guardian_request_not_found: 'The guardian request could not be found.',
  guardian_consent_not_withdrawable: 'This consent can no longer be withdrawn through this link.',
  guardian_consent_not_active: 'There is no active guardian consent for this participant.',
  invalid_date_of_birth: 'The date of birth is invalid.',
  guardian_consent_rejected: 'Guardian consent was not approved. Contact the organisers.',
  guardian_verification_pending: 'Guardian consent is awaiting independent verification.',
  guardian_consent_withdrawn: 'Guardian consent has been withdrawn. Participation is suspended.',
  participant_assent_required: 'The participant must read and agree to the assent statement.',
  assent_documents_outdated: 'The assent document has changed. Reload and review the latest version.',
  invalid_team_members: 'The team member list is invalid.',
  duplicate_team_member: 'A team member appears more than once.',
  team_member_ineligible: 'Every team member must have active eligibility.',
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
