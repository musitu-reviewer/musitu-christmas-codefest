// A small client for Supabase Auth (PKCE) and database functions, using fetch.
// Replace with @supabase/supabase-js once dependencies can be installed (docs/DECISIONS.md).
import { explain } from './lib.ts';

declare global {
  interface Window { CODEFEST?: { supabaseUrl: string; anonKey: string } }
}

interface Session { access_token: string; refresh_token: string; expires_at: number }

const KEY = 'codefest.session';
const VERIFIER = 'codefest.verifier';
const config = () => window.CODEFEST ?? { supabaseUrl: '', anonKey: '' };
export const configured = (): boolean => Boolean(config().supabaseUrl && config().anonKey);

export class ApiError extends Error {
  code: string;
  constructor(code: string) { super(explain(code)); this.code = code; }
}

async function call(path: string, body?: unknown, token?: string, method = 'POST'): Promise<any> {
  const { supabaseUrl, anonKey } = config();
  let res: Response;
  try {
    res = await fetch(supabaseUrl.replace(/\/$/, '') + path, {
      method,
      headers: { apikey: anonKey, authorization: `Bearer ${token ?? anonKey}`, 'content-type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  } catch {
    throw new ApiError('network');
  }
  const text = await res.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { throw new ApiError('bad_response'); }
  if (!res.ok) {
    if (res.status === 429) throw new ApiError('rate_limited');
    throw new ApiError(String(data?.error_code ?? data?.message ?? res.status));
  }
  return data;
}

const read = (): Session | null => {
  try { return JSON.parse(localStorage.getItem(KEY) ?? 'null'); } catch { return null; }
};
const store = (t: any): Session => {
  const s = { access_token: t.access_token, refresh_token: t.refresh_token, expires_at: Date.now() + t.expires_in * 1000 };
  localStorage.setItem(KEY, JSON.stringify(s));
  return s;
};

export async function session(): Promise<Session | null> {
  const s = read();
  if (!s || s.expires_at - Date.now() > 60_000) return s;
  try {
    return store(await call('/auth/v1/token?grant_type=refresh_token', { refresh_token: s.refresh_token }));
  } catch (e) {
    // Keep the session through a network failure; drop it if the server refused it.
    if (e instanceof ApiError && e.code === 'network') throw e;
    localStorage.removeItem(KEY);
    return null;
  }
}

const b64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');

async function challenge(): Promise<string> {
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(48)));
  localStorage.setItem(VERIFIER, verifier);
  return b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
}

const here = () => location.origin + location.pathname;

export async function signInWith(provider: 'google' | 'github'): Promise<void> {
  const q = new URLSearchParams({ provider, redirect_to: here(), code_challenge: await challenge(), code_challenge_method: 's256' });
  location.assign(`${config().supabaseUrl.replace(/\/$/, '')}/auth/v1/authorize?${q}`);
}

/** Passwordless sign-in. This is also how an account is recovered. */
export async function sendSignInLink(email: string): Promise<void> {
  await call(`/auth/v1/otp?redirect_to=${encodeURIComponent(here())}`, {
    email, create_user: true, code_challenge: await challenge(), code_challenge_method: 's256',
  });
}

/** Completes a sign-in when the provider or email link redirects back. */
export async function finishSignIn(): Promise<void> {
  const params = new URLSearchParams(location.search);
  const hash = new URLSearchParams(location.hash.slice(1));
  const code = params.get('code');
  const failed = params.get('error_code') ?? params.get('error') ?? hash.get('error_code') ?? hash.get('error');
  if (!code && !failed) return;
  history.replaceState(null, '', location.pathname);
  if (failed) throw new ApiError(failed);
  const verifier = localStorage.getItem(VERIFIER);
  if (!verifier) throw new ApiError('other_browser');
  localStorage.removeItem(VERIFIER);
  store(await call('/auth/v1/token?grant_type=pkce', { auth_code: code, code_verifier: verifier }));
}

export async function signOut(): Promise<void> {
  const s = read();
  localStorage.removeItem(KEY);
  if (s) await call('/auth/v1/logout', {}, s.access_token).catch(() => undefined);
}

export async function rpc<T = any>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const s = await session();
  if (!s) throw new ApiError('not_signed_in');
  return call(`/rest/v1/rpc/${name}`, args, s.access_token);
}

export async function select<T = any>(query: string): Promise<T[]> {
  const s = await session();
  return call(`/rest/v1/${query}`, undefined, s?.access_token, 'GET');
}
