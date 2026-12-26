// Builds the static site into dist/. Environment (all public values):
//   SUPABASE_URL, SUPABASE_ANON_KEY  connect sign-in and data; omit to show "not open yet"
//   SITE_URL                          absolute address, used for social sharing tags
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { buildSync } from 'esbuild';
import { layout, pages } from '../web/pages.mjs';

const root = new URL('..', import.meta.url).pathname;
const out = `${root}dist`;
const env = process.env;
const event = JSON.parse(readFileSync(`${root}config/event.json`, 'utf8'));

if (env.SUPABASE_ANON_KEY) {
  // A service role key in the browser would bypass every access rule.
  const part = env.SUPABASE_ANON_KEY.split('.')[1];
  const role = part && JSON.parse(Buffer.from(part, 'base64url').toString()).role;
  if (env.SUPABASE_ANON_KEY.startsWith('sb_secret_') || role === 'service_role') {
    throw new Error('SUPABASE_ANON_KEY holds a secret key. Use the anon (publishable) key.');
  }
}

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
for (const page of pages(event)) writeFileSync(`${out}/${page.file}`, layout(event, env, page));
for (const file of ['styles.css', 'favicon.svg', 'og.png']) {
  if (existsSync(`${root}web/${file}`)) cpSync(`${root}web/${file}`, `${out}/${file}`);
}
writeFileSync(`${out}/config.js`, `window.CODEFEST = ${JSON.stringify({
  supabaseUrl: env.SUPABASE_URL ?? '', anonKey: env.SUPABASE_ANON_KEY ?? '',
  timesConfirmed: event.timesConfirmed,
})};\n`);

// Response headers, in the format used by Netlify and Cloudflare Pages.
const api = env.SUPABASE_URL ? ` ${new URL(env.SUPABASE_URL).origin}` : '';
writeFileSync(`${out}/_headers`, `/*
  Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'${api}; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'
  Strict-Transport-Security: max-age=31536000
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=()
`);

buildSync({
  entryPoints: [`${root}web/src/app.ts`],
  outdir: `${out}/assets`, bundle: true, splitting: true, format: 'esm', target: 'es2022', minify: true, legalComments: 'eof',
});
// Duplicate the static site under the approved /codefest path.
const codefest = `${out}/codefest`;
mkdirSync(codefest, { recursive: true });
for (const entry of readdirSync(out, { withFileTypes: true })) {
  if (entry.name === 'codefest') continue;
  cpSync(`${out}/${entry.name}`, `${codefest}/${entry.name}`, { recursive: true });
}
console.log(`Built ${out} and ${codefest}`);
