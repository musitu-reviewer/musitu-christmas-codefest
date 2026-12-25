const STAGING_PROJECT_REF = 'xsafidbgrjkkxwzddysc';

export function stagingRequestGateEnabled({ projectRef, stagingTestEnabled }) {
  return projectRef === STAGING_PROJECT_REF && stagingTestEnabled === 'true';
}

export function guardianRequestGate({
  projectRef,
  registrationOpen,
  guardianRequestsOpen,
  stagingTestEnabled,
}) {
  if (registrationOpen === true) return true;
  return stagingRequestGateEnabled({ projectRef, stagingTestEnabled })
    && guardianRequestsOpen === true;
}
