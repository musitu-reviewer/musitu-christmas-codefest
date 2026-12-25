const STAGING_PROJECT_REF = 'xsafidbgrjkkxwzddysc';

export function guardianRequestGate({
  projectRef,
  registrationOpen,
  guardianRequestsOpen,
  stagingTestEnabled,
}) {
  if (registrationOpen === true) return true;
  return projectRef === STAGING_PROJECT_REF
    && guardianRequestsOpen === true
    && stagingTestEnabled === 'true';
}
