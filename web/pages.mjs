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
${site ? `<meta property="og:url" content="${esc(`${site}/${file}`)}">
<meta property="og:image" content="${esc(`${site}/og.png`)}">
<meta name="twitter:card" content="summary_large_image">` : ''}
<link rel="icon" href="favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="styles.css">
${script ? `<script src="config.js"></script>
<script type="module" src="assets/${script}.js"></script>` : ''}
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

const draft = '<p class="notice" role="note"><strong>Draft.</strong> This text is awaiting organiser and legal review and may change before registration opens.</p>';

const rubric = (event) => `<table><caption>Judging criteria</caption>
<thead><tr><th scope="col">Criterion</th><th scope="col">Weight</th></tr></thead>
<tbody>${event.rubric.map((r) => `<tr><th scope="row">${esc(r.criterion)}</th><td>${r.weight}%</td></tr>`).join('')}</tbody></table>`;

export function pages(event) {
  const provisional = event.timesConfirmed ? '' : ' (time of day to be confirmed)';
  const mail = `<a href="mailto:${esc(event.support)}">${esc(event.support)}</a>`;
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
  <p>Builders internationally, entering alone or in teams of up to ${event.maxTeamSize}. You need an email address you can verify. Further eligibility requirements, including any minimum age, are being confirmed by the organiser and will be published in the <a href="terms.html">terms</a>.</p>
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
  <p>Enter as an individual, or create a team and invite people by email from your dashboard.</p>
  <p class="actions"><a class="button" href="app.html">Register</a></p>
</section>` },

    { file: 'rules.html', title: 'Rules and judging', description: 'Competition rules and judging criteria.', body: `<h1>Rules and judging</h1>${draft}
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

    { file: 'privacy.html', title: 'Privacy policy', description: 'What the event collects and why.', body: `<h1>Privacy policy</h1>${draft}
<p>${esc(event.organiser)} runs this event. Contact ${mail} about your data.</p>
<h2>What is collected and why</h2>
<table><caption>Personal data</caption><thead><tr><th scope="col">Data</th><th scope="col">Why</th></tr></thead><tbody>
<tr><th scope="row">Email address, and the sign-in identifier and basic profile from Google or GitHub</th><td>To sign you in, verify you and send event messages</td></tr>
<tr><th scope="row">Display name</th><td>To show teammates and organisers who you are</td></tr>
<tr><th scope="row">Country (optional)</th><td>To understand international participation</td></tr>
<tr><th scope="row">Team preference and track</th><td>To plan the event</td></tr>
<tr><th scope="row">Kiro interest (optional)</th><td>To know who wants information about Kiro</td></tr>
<tr><th scope="row">Team membership, invitations and project entries</th><td>To run the competition</td></tr>
<tr><th scope="row">Sign-in and security events</th><td>To protect accounts and investigate abuse</td></tr>
</tbody></table>
<h2>Service providers and international access</h2>
<p>The platform is intended to use Supabase for identity and database services, a transactional email provider for event messages, and a static hosting provider. Final provider names, processing locations and contractual terms must be confirmed before launch. Google and GitHub sign-in are optional alternatives to email sign-in; their own privacy terms apply.</p>
<h2>Retention and your choices</h2>
<p>Retention periods and deletion procedures are awaiting organiser and legal approval. Contact ${mail} to request access, correction or deletion, or to raise a privacy concern. Some records may need to be retained where lawfully required for event integrity, security or dispute resolution; this must be confirmed before launch.</p>
<h2>Cookies and local storage</h2>
<p>Authentication uses browser storage managed by Supabase Auth to maintain your signed-in session. The event site does not currently use advertising cookies. Confirm the final cookie and analytics inventory before launch.</p>
<h2>Children</h2>
<p>Minimum age and guardian consent requirements have not yet been approved. Do not open registration until the organiser has published the eligibility and consent rules.</p>
<h2>Contact</h2><p>Privacy contact: ${mail}. The legal identity and address of the data controller must be added before publication.</p>` },

    { file: 'terms.html', title: 'Terms', description: 'Participation terms.', body: `<h1>Terms of participation</h1>${draft}
<p>By registering, you agree to follow these terms and the <a href="conduct.html">code of conduct</a>.</p>
<h2>Eligibility</h2><p>Eligibility, minimum age, guardian consent, country restrictions and organiser discretion are pending approval. These terms are not final until those decisions are published.</p>
<h2>Your work and intellectual property</h2><p>You keep ownership of your work. You grant the organiser permission to review and demonstrate your submission for judging and event promotion, subject to your approval of any promotional use that identifies you or includes non-public information. Final licensing and publicity terms require legal review.</p>
<h2>Fair participation</h2><p>Do not misrepresent authorship, copy another entrant's work, interfere with another team, exploit the platform or submit unlawful or harmful material. The organiser may investigate credible reports and apply proportionate action under a published process.</p>
<h2>Submissions and judging</h2><p>Submission requirements and judging criteria are published in the <a href="rules.html">competition rules</a>. Judges, conflicts, appeals, late submissions and prize fulfilment terms are pending organiser approval.</p>
<h2>Changes and cancellation</h2><p>The organiser may update event details where necessary, with reasonable notice. Cancellation, force majeure, liability limits and dispute jurisdiction require legal review and must be finalised before registration opens.</p>
<h2>Contact</h2><p>Questions: ${mail}. Legal organiser identity and registered address must be added before publication.</p>` },

    { file: 'conduct.html', title: 'Code of conduct', description: 'Expected conduct for participants.', body: `<h1>Code of conduct</h1>${draft}
<p>Everyone taking part should be able to build and collaborate in a respectful environment.</p>
<h2>Expected behaviour</h2><ul>
<li>Be respectful and constructive, including when giving feedback.</li>
<li>Respect privacy, consent, boundaries and intellectual property.</li>
<li>Do not harass, threaten, discriminate against, impersonate or target another person.</li>
<li>Do not publish another person's personal information without permission.</li>
<li>Do not attack the event platform, other teams or third-party services.</li>
<li>Clearly disclose material use of AI-generated work and respect track-specific rules.</li>
</ul>
<h2>Reporting and response</h2><p>Report a concern to ${mail}. Include enough detail for the organiser to investigate, but do not circulate sensitive information publicly. The organiser will review reports fairly and may take proportionate action, including warnings, removal of content or disqualification where justified. A named safeguarding contact, response time and appeal process must be approved before launch.</p>
<h2>Scope</h2><p>This code applies to event registration, online collaboration spaces, submissions and event-related communications.</p>` },

    { file: 'app.html', title: 'Participant dashboard', description: 'Register, sign in, form a team and submit a project.', script: 'app', body: `<h1>Participant dashboard</h1>
<p>Register, create or join a team, and submit your project.</p>
<div id="status" role="status" aria-live="polite"></div>
<div id="app"><p>Loading…</p></div>` },

    { file: 'admin.html', title: 'Organiser area', description: 'Private event administration.', script: 'admin', body: `<h1>Organiser area</h1>
<p>Only authorised organisers can access this area.</p>
<div id="status" role="status" aria-live="polite"></div>
<div id="app"><p>Loading…</p></div>` },
  ];
}
