// TEST ONLY. Serves dist/ and emulates the small Supabase Auth/PostgREST surface used in E2E.
// Sign-in is simulated; every data call runs the real database functions in PostgreSQL.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { asAsync, sql, q } from '../db/helpers.mjs';

const dist = new URL('../../dist/', import.meta.url);
const types = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png' };

export async function gateway(port) {
  const codes = new Map();
  const links = new Map();
  const origin = `http://127.0.0.1:${port}`;
  const authUser = (id, email) => ({
    id, aud: 'authenticated', role: 'authenticated', email,
    email_confirmed_at: new Date().toISOString(),
    app_metadata: { provider: email.split('@')[0].includes('google') ? 'google' :
      email.split('@')[0].includes('github') ? 'github' : 'email', providers: ['email'] },
    user_metadata: {}, created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
  });

  const userFor = (email) => {
    const found = sql(`select id || '|' || email from auth.users where email = ${q(email)}`);
    if (found) {
      const [id, address] = found.split('|');
      return { id, email: address };
    }
    const id = randomUUID();
    sql(`insert into auth.users values (${q(id)}, ${q(email)}, now())`);
    return { id, email };
  };
  const issue = (email, challenge, redirect) => {
    const code = randomUUID();
    codes.set(code, { user: userFor(email), challenge });
    const to = new URL(redirect);
    to.searchParams.set('code', code);
    return to.href;
  };

  const functions = Object.fromEntries(sql(`select proname || '|' || prorettype::regtype || '|' || proretset
    from pg_proc where pronamespace = 'public'::regnamespace`).split('\\n').map((l) => {
    const [name, ret, set] = l.split('|');
    return [name, { ret, set: set === 'true' }];
  }));
  const literal = (v) => v === null ? 'null' : typeof v === 'object' ? `${q(JSON.stringify(v))}::jsonb` : typeof v === 'string' ? q(v) : String(v);

  const server = createServer(async (req, res) => {
    const url = new URL(req.url, origin);
    let body = '';
    for await (const chunk of req) body += chunk;
    const data = body ? JSON.parse(body) : {};
    const send = (status, value) => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(value === undefined ? '' : typeof value === 'string' ? value : JSON.stringify(value));
    };
    const bearer = req.headers.authorization?.replace('Bearer ', '') ?? '';
    const user = bearer === 'test-service' ? 'service' : bearer.startsWith('test.') ? bearer.slice(5) : null;

    if (url.pathname === '/auth/v1/otp') {
      links.set(data.email, issue(data.email, data.code_challenge, url.searchParams.get('redirect_to')));
      return send(200, {});
    }
    if (url.pathname === '/auth/v1/authorize') {
      const to = issue(`${url.searchParams.get('provider')}-user@example.test`,
        url.searchParams.get('code_challenge'), url.searchParams.get('redirect_to'));
      res.writeHead(302, { location: to });
      return res.end();
    }
    if (url.pathname === '/auth/v1/token') {
      const c = codes.get(data.auth_code);
      const ok = c && createHash('sha256').update(data.code_verifier).digest('base64url') === c.challenge;
      if (!ok) return send(400, { error_code: 'bad_code_verifier' });
      codes.delete(data.auth_code);
      return send(200, {
        access_token: `test.${c.user.id}`, token_type: 'bearer', refresh_token: 'r', expires_in: 3600,
        user: authUser(c.user.id, c.user.email),
      });
    }
    if (url.pathname === '/auth/v1/user' && user && user !== 'service') {
      const email = sql(`select email from auth.users where id = ${q(user)}`);
      return send(200, authUser(user, email));
    }
    if (url.pathname === '/auth/v1/logout') return send(204);

    try {
      if (url.pathname.startsWith('/rest/v1/rpc/')) {
        const name = url.pathname.split('/').pop();
        const fn = functions[name];
        if (!fn) return send(404, { message: 'not_found' });
        const args = Object.entries(data).map(([k, v]) => {
          if (!/^p_[a-z_]+$/.test(k)) throw new Error('bad argument name');
          return `${k} => ${literal(v)}`;
        }).join(', ');
        const call = `public.${name}(${args})`;
        const r = await asAsync(user, fn.set ? `select coalesce(json_agg(t), '[]') from ${call} t`
          : fn.ret === 'void' ? `select ${call}` : `select to_json(${call})`);
        if (!r.ok) return send(400, { code: 'P0001', message: /ERROR: {2}(.*)/.exec(r.err)?.[1] });
        return fn.ret === 'void' ? send(204) : send(200, r.out || 'null');
      }
      const table = /^\\/rest\\/v1\\/(tracks|event_settings|audit_log)$/.exec(url.pathname)?.[1];
      if (table) {
        const order = table === 'audit_log' ? 'order by id desc limit 100' : table === 'tracks' ? 'order by id' : '';
        const r = await asAsync(user, `select coalesce(json_agg(t), '[]') from (select * from public.${table} ${order}) t`);
        return r.ok ? send(200, r.out) : send(403, { message: 'forbidden' });
      }
    } catch (e) {
      return send(500, { message: e.message });
    }

    const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    try {
      if (file.includes('..')) throw new Error('no');
      const content = await readFile(new URL(file, dist));
      res.writeHead(200, { 'content-type': types[file.split('.').pop()] ?? 'text/plain' });
      res.end(content);
    } catch {
      res.writeHead(404);
      res.end('Not found');
    }
  });
  await new Promise((ok) => server.listen(port, '127.0.0.1', ok));
  return { origin, link: (email) => links.get(email), close: () => { server.closeAllConnections(); server.close(); } };
}
