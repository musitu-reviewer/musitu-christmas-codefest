// Static page templates. All event facts come from config/event.json.
export const esc = (v) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const when = (iso) => new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Africa/Harare', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit',
}).format(new Date(iso));

export function layout(event, env, { file, title, description, body, script }) {
  const csp = ["default-src 'self'", "script-src 'self'", "style-src 'self'", "img-src 'self' data:",
    `connect-src 'self'${env.SUPABASE_URL ? ' ' + new URL(env.SUPABASE_URL).origin : ''}`,
    "object-src 'none'", "base-uri 'none'", "form-action 'self'"].join('; ');
  const full = file === 'index.html' ? event.name : `${title} · ${event.name}`;
  const nav = [['index.html#tracks', 'Tracks'], ['index.html#programme', 'Programme'],
    ['rules.html', 'Rules'], ['faq.html', 'FAQ'], ['app.html', 'Register / sign in']];
  const site = env.SITE_URL ? env.SITE_URL.replace(/\/$/, '') : '';
  const canonical = site ? (file === 'index.html' ? site : `${site}/${file}`) : '';
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${esc(csp)}">
<meta name="referrer" content="strict-origin-when-cross-origin">
<title>${esc(full)}</title>
<meta name="description" content="${esc(description)}">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(full)}">
<meta property="og:description" content="${esc(description)}">
${site ? `<link rel="canonical" href="${esc(canonical)}">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:image" content="${esc(`${site}/og.png`)}">
<meta name="twitter:card" content="summary_large_image">` : ''}
<link rel="icon" href="favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="styles.css">
${script ? `<script src="config.js" defer></script>\n<script type="module" src="assets/${script}.js"></script>` : ''}
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="top">
  <a class="brand" href="index.html"><img src="favicon.svg" alt="" width="32" height="32"><span>MUSITU <em>Codefest</em></span></a>
  <nav aria-label="Main">${nav.map(([href, label]) => `<a href="${href}"${href === file ? ' aria-current="page"' : ''}>${label}</a>`).join('')}</nav>
</header>
<main id="main" tabindex="-1">
${body}
</main>
<footer>
  <p>Organised by ${esc(event.organiser)}. Questions: <a href="mailto:${esc(event.support)}">${esc(event.support)}</a></p>
  <p><a href="privacy.html">Privacy</a> <a href="terms.html">Terms</a> <a href="conduct.html">Code of conduct</a> <a href="rules.html">Rules and judging</a></p>
  <p>All times are ${esc(event.timezoneLabel)}.</p>
</footer>
</body>
</html>
`;
}

const draft = '<p class="notice" role="note"><strong>Draft.</strong> This text is awaiting final internal organiser review and may change before registration opens.</p>';

const rubric = (event) => `<table><caption>Judging criteria</caption>
<thead><tr><th scope="col">Criterion</th><th scope="col">Weight</th></tr></thead>
<tbody>${event.rubric.map((r) => `<tr><th scope="row">${esc(r.criterion)}</th><td>${r.weight}%</td></tr>`).join('')}</tbody></table>`;

export function pages(event) {
  const retention = event.dataRetention?.ordinaryParticipantRecordsDeleteOrAnonymiseBy;
  const retentionDate = retention
    ? new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Harare', day: 'numeric', month: 'long', year: 'numeric' })
      .format(new Date(`${retention}T12:00:00Z`))
    : 'within six months of the results';
  const provisional = event.timesConfirmed ? '' : ' (time of day to be confirmed)';
  const mail = `<a href="mailto:${esc(event.support)}">${esc(event.support)}</a>`;
  // One cell per day from 2 to 12 January.
  const days = Array.from({ length: 11 }, (_, i) => {
    const d = i + 2;
    const kind = d <= 9 ? 'build' : 'judge';
    return `<li class="${kind}${d === 9 ? ' due' : ''}${d === 12 ? ' result' : ''}"><b>${d}</b><span class="sr">January: ${d === 9 ? 'build and submission deadline' : d === 12 ? 'judging and results' : d <= 9 ? 'build' : 'judging'}</span></li>`;
  }).join('');

  return [
    { file: 'index.html', title: 'Home', description: 'A build event from 2 to 12 January 2027, organised by MUSITU. Enter alone or in a team of up to four.', body: `
<section class="hero">
  <p class="kicker">2 – 12 January 2027</p>
  <h1>Start the year by building something that matters.</h1>
  <p class="lede">${esc(event.name)} is a build event organised by ${esc(event.organiser)}. Pick one of eight tracks, work alone or with up to three others, and ship a working project in eight days.</p>
  <p class="actions"><a class="button" href="app.html">Register</a><a class="button quiet" href="#tracks">See the tracks</a></p>
  <ol class="days" aria-label="Event days in January 2027">${days}</ol>
  <p class="legend"><span class="key build"></span>Build <span class="key judge"></span>Judging</p>
  <p>Submissions close ${esc(when(event.deadline))}, ${esc(event.timezoneLabel)}${provisional}.</p>
</section>
<section aria-labelledby="about">
  <h2 id="about">Why take part</h2>
  <ul class="cards three">
    <li><h3>Build for real use</h3><p>Entries need a working demonstration and a code repository, not only an idea.</p></li>
    <li><h3>Build responsibly</h3><p>Safety and reliability carry a fifth of the score.</p></li>
    <li><h3>Build your way</h3><p>Use the tools you know. Kiro is optional and never affects your result.</p></li>
  </ul>
</section>
<section aria-labelledby="who">
  <h2 id="who">Who can take part</h2>
  <p>Adults aged 18 or older may register independently. Young people aged 13–17 may participate only after an individual parent or legal guardian completes verified consent and the participant provides their own assent. Children under 13 are not eligible for this event. International participation is allowed wherever lawful. You may enter individually or as a team of up to ${event.maxTeamSize}. You need an email address you can verify. Read the <a href="terms.html">terms of participation</a> before registration opens.</p>
</section>
<section aria-labelledby="tracks">
  <h2 id="tracks">Eight challenge tracks</h2>
  <ul class="cards">${event.tracks.map((t) => `<li><h3>${esc(t.name)}</h3><p>${esc(t.summary)}</p><p class="eg">Example problems</p><ul>${t.examples.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></li>`).join('')}</ul>
</section>
<section aria-labelledby="programme">
  <h2 id="programme">Programme and deadlines</h2>
  <ol class="programme">${event.programme.map((p) => `<li><p class="when">${esc(p.when)}</p><h3>${esc(p.title)}</h3><p>${esc(p.detail)}</p></li>`).join('')}</ol>
</section>
<section aria-labelledby="judging">
  <h2 id="judging">How projects are judged</h2>
  ${rubric(event)}
  <p><a href="rules.html">Read the competition rules</a></p>
</section>
<section class="cta" aria-labelledby="join">
  <h2 id="join">Alone or together</h2>
  <p>Register now and tell us whether you plan to enter alone or in a team. Team tools and project submission are not open in the dashboard yet.</p>
  <p class="actions"><a class="button" href="app.html">Register</a></p>
</section>` },

    { file: '404.html', title: 'Page not found', description: 'This page does not exist.', body: `<h1>Page not found</h1>
<p>That address does not match a page. <a href="index.html">Go to the home page</a> or email ${mail}.</p>` },

    { file: 'rules.html', title: 'Rules and judging', description: 'Competition rules and judging criteria.', body: `<h1>Rules and judging</h1>${draft}
<p>Team creation and project submission are not open in the dashboard yet. These rules apply when they open.</p>
<h2>Entering</h2><ul>
<li>Enter as an individual or as a team of at most ${event.maxTeamSize} people.</li>
<li>Each person belongs to at most one team and has one entry: their own, or their team's.</li>
<li>Kiro is optional. Using it, or not, has no effect on eligibility, judging or winning.</li></ul>
<h2>Submitting</h2><ul>
<li>A submission needs a title, summary, problem statement, solution description, track, repository address and working demonstration address. A video is optional. Addresses must start with https.</li>
<li>Entries can be saved from the opening of the event and edited until the deadline: ${esc(when(event.deadline))}, ${esc(event.timezoneLabel)}${provisional}.</li>
<li>Late submissions are not accepted unless the organiser announces a late window.</li>
<li>Team membership is locked when submissions close.</li></ul>
<h2>Judging and results</h2>
<p>Judging runs from 10 to 12 January. ${event.winningTeams} winning teams are announced on 12 January. Judges and prizes have not been announced.</p>
${rubric(event)}` },

    { file: 'faq.html', title: 'Questions', description: 'Frequently asked questions.', body: `<h1>Frequently asked questions</h1>
${event.faq.map((f) => `<details><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join('')}
<p>Still stuck? Email ${mail}.</p>` },

    { file: 'privacy.html', title: 'Privacy policy', description: 'How MUSITU collects, uses, protects and retains personal information for Codefest.', body: `<h1>Privacy policy</h1>
<p><strong>Last updated: 26 December 2026</strong></p>
<p>MUSITU is the organiser of MUSITU Christmas Codefest 2026/27 and is responsible for the personal information described in this notice. For privacy questions or requests, contact <a href="mailto:support@mftintelligence.com">support@mftintelligence.com</a>.</p>
<h2>Information we collect and why</h2>
<table><caption>Personal information and purposes</caption><thead><tr><th scope="col">Information</th><th scope="col">Purpose</th></tr></thead><tbody>
<tr><th scope="row">Email address, sign-in identifier and basic profile information</th><td>Account access, identity verification and event communications.</td></tr>
<tr><th scope="row">Internet address and browser details</th><td>Session security, abuse prevention and operation of the website.</td></tr>
<tr><th scope="row">Display name</th><td>To identify you to teammates and authorised organisers.</td></tr>
<tr><th scope="row">Country (optional), team preference and track</th><td>Event administration and understanding participation.</td></tr>
<tr><th scope="row">Kiro interest (optional)</th><td>To identify people who request information. It does not affect eligibility or judging.</td></tr>
<tr><th scope="row">Date of birth and age band</th><td>Eligibility and the appropriate safeguarding and consent process. Date of birth is stored in a restricted private database area and is not shown on participant profiles.</td></tr>
<tr><th scope="row">Guardian name, email, optional phone number and stated relationship</th><td>To administer and verify parent or legal guardian consent for participants aged 13–17. These details are restricted and are not shown to other participants.</td></tr>
<tr><th scope="row">Consent, contact verification, review decision, review method and audit events</th><td>To document guardian consent, human review, withdrawal and safeguarding accountability.</td></tr>
<tr><th scope="row">Participant assent and document versions</th><td>To record the participant's own agreement and the versions of the relevant notices and consent documents.</td></tr>
<tr><th scope="row">Optional photo, video and marketing permissions</th><td>To record separate publicity choices. These permissions are optional and off by default.</td></tr>
<tr><th scope="row">Accepted terms version and timestamp</th><td>To maintain a record of your agreement.</td></tr></tbody></table>
<section id="children"><h2>Children's privacy and safeguarding</h2>
<p>Adults aged 18 or older may register independently. Participants aged 13–17 may participate only after a parent or legal guardian personally confirms their authority, gives participation consent and acknowledges this notice through the secure consent process, and MUSITU independently reviews the guardianship authority. The participant must also provide their own assent. Children under 13 are not eligible.</p>
<p>A participant cannot give consent on a guardian's behalf. Control of a guardian email address does not, by itself, prove guardianship. A human reviewer records the method used to assess authority. A reviewer cannot approve a request concerning their own child.</p>
<p>Guardian details, date of birth, consent status and review records are restricted and are not public or displayed on participant profiles. Publicity permissions are separate, optional and off by default. Declining publicity does not affect participation.</p>
<p>A parent or legal guardian may withdraw consent using the secure withdrawal link supplied in the consent communication or by contacting <a href="mailto:support@mftintelligence.com">support@mftintelligence.com</a>. Withdrawal suspends the linked minor's participation. Young participants may also contact MUSITU for help exercising their rights.</p>
<p>Safeguarding and eligibility records are accessible only to authorised personnel and systems that need them to perform these duties. Internal safeguarding appointments and contact arrangements are not published on the website.</p></section>
<h2>How information is used and decisions are made</h2>
<p>MUSITU uses personal information only to operate and secure Codefest, administer accounts and participation, communicate about the event, apply eligibility and safeguarding requirements, manage teams and submissions, judge entries, administer prizes and meet applicable obligations.</p>
<p>Automated tools may assist with routine checks. Decisions affecting eligibility, guardian approval or disqualification receive human review; participants are not rejected solely by an automated decision without appropriate human oversight.</p>
<h2>Who may receive information</h2>
<p>Information is shared only where necessary with categories of recipients such as website hosting, database and authentication providers; identity and sign-in providers; email delivery providers; authorised MUSITU organisers; and public authorities where disclosure is legally required. Access is limited to the information needed for the relevant purpose. MUSITU does not sell participant information or use it for unrelated advertising.</p>
<h2>International processing</h2>
<p>Some service processes may handle information in countries other than the country where you are located. MUSITU states that the relevant provider agreements and international data-transfer arrangements have been completed. Appropriate safeguards and disclosures apply to those transfers. For further information about the arrangements relevant to your information, contact <a href="mailto:support@mftintelligence.com">support@mftintelligence.com</a>.</p>
<h2>Security and data breaches</h2>
<p>MUSITU restricts access to authorised people who need the information and uses appropriate technical and organisational safeguards to protect personal information during transmission, storage and use. No method of storage or transmission can be guaranteed completely secure.</p>
<p>If MUSITU becomes aware of a suspected personal-data breach, it will investigate and seek to contain it, document the incident, and notify affected individuals and relevant authorities where required by law.</p>
<h2>Your browser</h2>
<p>Your sign-in session is kept in this browser's local storage until you sign out. The website does not use advertising or analytics cookies or tracking tools.</p>
<h2>Retention</h2>
<p>Ordinary participant records will be deleted or irreversibly anonymised by ${retentionDate}. Minimum winner, prize, audit, safeguarding or legally required records may be retained for longer only where necessary, with the reason documented.</p>
<h2>Your privacy rights</h2>
<p>Subject to applicable law and its limitations, you may request access to your personal information, correction of inaccurate information, deletion, restriction of certain processing, or object to certain processing. You may withdraw consent where processing is based on consent, including guardian consent. You may also raise a complaint with the competent data protection authority under applicable law.</p>
<p>To make a request, ask a question or raise a concern, contact <a href="mailto:support@mftintelligence.com">support@mftintelligence.com</a>. MUSITU may need to verify your identity or authority before responding and will consider the rights and interests of the young person concerned.</p>
<h2>Changes to this notice</h2>
<p>MUSITU may update this notice when its practices or legal requirements change. The current version and its last-updated date will be published on this page.</p>` },

    { file: 'terms.html', title: 'Terms of participation', description: 'Terms for taking part in MUSITU Christmas Codefest 2026/27.', body: `<h1>MUSITU Christmas Codefest 2026/27 — Terms of participation</h1>
<p><strong>Organiser:</strong> MUSITU · <strong>Event:</strong> 2–12 January 2027 · <strong>Time zone:</strong> Africa/Harare (UTC+2)</p>
<p><strong>Contact:</strong> ${mail}</p>
<p>These Terms are effective only when the approved final version is published and made available before registration or participation requiring acceptance.</p>
<h2>1. Agreement and related policies</h2>
<p>By registering or participating, you agree to these Terms, the published competition rules, the Code of Conduct and the Privacy Policy. Read these documents together. Eligibility, guardian-consent and safeguarding requirements apply wherever they impose specific protections.</p>
<h2>2. Eligibility and age requirements</h2>
<ul><li>Adults aged 18 or older on the date of registration may register independently.</li>
<li>Participants aged 13–17 may participate only after an individual parent or legal guardian has given affirmative consent, contact verification has completed, MUSITU has independently reviewed guardianship authority, and the participant has provided their own assent.</li>
<li>Children under 13 are not eligible.</li>
<li>Every minor on a team must independently satisfy the same requirements.</li>
<li>International participation is permitted wherever lawful and subject to applicable local requirements.</li>
<li>MUSITU may request proportionate information needed to verify eligibility. Identity documents and biometric information are not standard requirements.</li></ul>
<p>Providing an email address or controlling a guardian email account does not, by itself, establish legal guardianship.</p>
<h2>3. Accounts and registration</h2>
<p>Provide accurate information, use an account you are authorised to control, and keep your sign-in credentials secure. Each participant may maintain only one event account and may belong to no more than one team. Do not impersonate another person, misrepresent age or authority, bypass eligibility controls, share authentication codes or access another person's account.</p>
<p>A minor's registration is not complete until guardian verification, human review and participant assent are complete.</p>
<h2>4. Event dates and submissions</h2>
<ul><li><strong>Build period opens:</strong> 2 January 2027, 00:00 CAT.</li>
<li><strong>Submission deadline:</strong> 9 January 2027, 23:59:59 CAT.</li>
<li><strong>Judging:</strong> 10–12 January 2027.</li>
<li><strong>Results:</strong> 12 January 2027, 18:00 CAT.</li></ul>
<p>Entries may be individual or teams of up to four people. Submissions must include the required title, summary, problem statement, solution description, selected track, repository address and working demonstration address. A demonstration video is optional. Permitted edits must be completed before the deadline. Late submissions are not accepted unless MUSITU expressly announces a late window. Team membership locks when submissions close.</p>
<h2>5. Originality, third-party material and project ownership</h2>
<p>You retain ownership of the project and original intellectual property you create. You must have the rights or permissions needed to submit all code, content, data, models, images and other materials, identify and credit third-party material, and comply with applicable licences and terms. Do not submit work that unlawfully copies another person's work, infringes rights, misuses confidential information or contains material you are not authorised to disclose.</p>
<p>Submitting a project gives MUSITU and authorised judges a limited, non-exclusive permission to access, run, test, review and reproduce submitted materials as reasonably necessary to administer, assess, verify and document the competition. This permission does not transfer ownership or grant a general commercial licence.</p>
<p>Public showcase, promotional use of an image or identifiable personal information, or other publicity use must follow the separate applicable publicity permissions. Publicity permission is optional and is not a condition of eligibility or winning.</p>
<h2>6. Acceptable conduct and project safety</h2>
<p>Follow the Code of Conduct and respect participants, organisers, judges, mentors and the public. Entries must not facilitate harm, exploitation, harassment, deception, unlawful surveillance, credential theft, unauthorised access or other unlawful or unsafe activity. Do not attack event infrastructure, interfere with another entry, access systems or data without permission, manipulate judging or bypass security controls.</p>
<p>AI-generated or AI-assisted work is permitted where you have the necessary rights and remain responsible for the submitted work, its claims, safety and operation. Kiro is optional and its use or non-use has no effect on eligibility, judging or winning.</p>
<h2>7. Teams and individual responsibility</h2>
<p>Each team member must independently satisfy eligibility and consent requirements. Team members are responsible for ensuring their participation and contributions are authorised. A team must not add, retain or submit an ineligible member. Raise team disputes or membership changes with MUSITU before the submission deadline.</p>
<h2>8. Judging and results</h2>
<p>Entries are assessed against the published criteria:</p>
${rubric(event)}
<p>Three winning teams are intended to be announced on 12 January 2027. Judges and prize details have not yet been announced. MUSITU will publish confirmed prize information and additional prize-administration conditions before awards are made.</p>
<p>Judging is based on the published criteria and available submission evidence. Judges and organisers must disclose relevant conflicts of interest and recuse themselves where required. MUSITU may verify functionality, originality, eligibility and compliance.</p>
<h2>9. Disqualification and enforcement</h2>
<p>MUSITU may investigate credible concerns involving ineligibility, false information, plagiarism, intellectual-property infringement, unsafe conduct, interference with the event, manipulation of judging or breaches of these Terms. Restrictions, suspensions or disqualification must be proportionate and recorded with reasons. A person implicated in a report must not access restricted incident records or determine that report's outcome.</p>
<p>Safeguarding measures may be taken where necessary to protect participants, including minors. Safety measures may take priority over the event schedule or competition result.</p>
<h2>10. Minors, guardians and safeguarding</h2>
<p>A parent or legal guardian must complete the required consent process for every participant aged 13–17. The participant must separately provide their own assent. A guardian may withdraw consent through the secure withdrawal process or by contacting ${mail}. Withdrawal suspends the linked minor's participation.</p>
<p>Adult organisers, judges and mentors must use official, auditable event channels for event-related communication with minors and follow safeguarding procedures. Unsupervised private contact with minors is prohibited except under the documented safeguarding procedure.</p>
<p>A minor's prize must use an appropriate guardian-visible process. A prize must not be conditional on publicity consent, promotional participation, unrelated personal data or private contact.</p>
<h2>11. Prizes</h2>
<p>Three winning teams are planned. Specific prizes, eligibility checks, delivery arrangements, applicable taxes or costs, and guardian procedures for minor winners will be published when confirmed. Do not provide passwords, authentication codes, banking credentials or unnecessary identity information to claim a prize. Prize arrangements will be communicated through official event channels.</p>
<h2>12. Withdrawal and removal</h2>
<p>A participant may withdraw through the available dashboard process or by contacting ${mail}. MUSITU may restrict access or remove an entry where necessary to enforce these Terms, protect participants, respond to a security or safeguarding incident, or comply with applicable law. Where appropriate, the participant will be informed of the reason and available next steps.</p>
<h2>13. Privacy and retention</h2>
<p>Personal information is handled under the published Privacy Policy. MUSITU does not sell participant information or use it for unrelated advertising. Ordinary participant records are scheduled for deletion or irreversible anonymisation by ${retentionDate}, subject to the limited, documented exceptions described in the Privacy Policy for winner, prize, audit, safeguarding or legally required records.</p>
<p>Optional publicity permissions are separate from participation and may be declined or withdrawn without affecting eligibility or judging.</p>
<h2>14. Event changes, interruption or cancellation</h2>
<p>MUSITU may make reasonable changes to the programme, arrangements or deadlines where necessary for safety, security, technical reliability, operational reasons or circumstances beyond its reasonable control. Where reasonably practicable, material changes will be communicated through official event channels. MUSITU will seek to treat participants fairly and preserve competition integrity.</p>
<h2>15. Contact and concerns</h2>
<p>Questions about registration, these Terms, privacy, withdrawal or event administration may be sent to ${mail}. Safeguarding concerns may be reported through the same official contact route with the subject line <strong>Safeguarding concern</strong>. Do not include unnecessary sensitive information in an initial report.</p>
<h2>16. Effective date and changes</h2>
<p>These Terms become effective only when MUSITU publishes an approved final version and makes it available before registration or participation requiring acceptance. The published version and its version identifier will be recorded. Material changes may require participants to review and accept the updated Terms before continuing.</p>` },

    { file: 'conduct.html', title: 'Code of conduct', description: 'How we treat each other.', body: `<h1>Code of conduct</h1>${draft}
<p>This event is for everyone who wants to build, whatever their background or experience.</p>
<ul><li>Be respectful and patient, especially with beginners.</li>
<li>No harassment, discrimination, threats or unwanted contact.</li>
<li>Do not access other people's accounts, data or work without permission.</li>
<li>Do not build things designed to harm, deceive or surveil people.</li></ul>
<p>Report a concern to ${mail}. Reports are handled as privately as possible.</p>` },

    { file: 'app.html', title: 'Your dashboard', description: 'Register for the event and manage your registration.', script: 'app', body: `<h1>Your dashboard</h1>
<p id="status" role="status" aria-live="polite"></p>
<div id="app"><noscript><p>The dashboard needs JavaScript. Email ${mail} if you cannot use it.</p></noscript></div>` },

  ];
}
