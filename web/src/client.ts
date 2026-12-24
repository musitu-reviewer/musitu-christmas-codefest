// Sign-in uses Supabase's maintained auth library (PKCE). Data calls go to database functions.
import { AuthClient, type Session } from '@supabase/auth-js';
import { explain } from './lib.ts';

declare global {
  interface Window { CODEFEST?: { supabaseUrl: string; anonKey: string } }
}

const KEY = 'codefest.session';
const config = () => window.CODEFEST ?? { supabaseUrl: '', anonKey: '' };
export const configured = (): boolean => Boolean(config().supabaseUrl && config().anonKey);
const base = () => config().supabaseUrl.replace(/\/$/, '');

export class ApiError extends Error {
  code: string;
  constructor(code: string) { super(explain(code)); this.code = code; }
}

/** New Supabase keys (sb_…) are not JWTs and go in `apikey` only. */
function headers(token?: string): Record<string, string> {
  const key = config().anonKey;
  const bearer = token ?? (key.startsWith('sb_') ? null : key);
  return { apikey: key, ...(bearer ? { authorization: `Bearer ${bearer}` } : {}) };
}

let client: InstanceType<typeof AuthClient> | null = null;
const auth = () => (client ??= new AuthClient({
  url: `${base()}/auth/v1`, headers: headers(), storageKey: KEY, flowType: 'pkce',
  persistSession: true, autoRefreshToken: true, detectSessionInUrl: false,
}));

function check(error: { code?: string | undefined; status?: number | undefined; name?: string } | null): void {
  if (!error) return;
  if (error.status === 429) throw new ApiError('rate_limited');
  if (error.name === 'AuthRetryableFetchError') throw new ApiError('network');
  if (error.name === 'AuthPKCECodeVerifierMissingError') throw new ApiError('other_browser');
  throw new ApiError(error.code ?? 'sign_in_failed');
}

export async function session(): Promise<Session | null> {
  const { data, error } = await auth().getSession();
  if (error?.name === 'AuthRetryableFetchError') throw new ApiError('network');
  return data.session;
}

const here = () => location.origin + location.pathname;

export async function signInWith(provider: 'google' | 'github'): Promise<void> {
  const { error } = await auth().signInWithOAuth({ provider, options: { redirectTo: here() } });
  check(error);
}

/** Passwordless sign-in. This is also how an account is recovered. */
export async function sendSignInLink(email: string): Promise<void> {
  const { error } = await auth().signInWithOtp({ email, options: { emailRedirectTo: here(), shouldCreateUser: true } });
  check(error);
}

/** Completes a sign-in when the provider or email link redirects back. */
export async function finishSignIn(): Promise<void> {
  const params = new URLSearchParams(location.search);
  const hash = new URLSearchParams(location.hash.slice(1));
  const code = params.get('code');
  const failed = params.get('error_code') ?? params.get('error') ?? hash.get('error_code') ?? hash.get('error');
  if (!code && !failed) return;
  try {
    if (failed) throw new ApiError(failed);
    check((await auth().exchangeCodeForSession(code!)).error);
  } finally {
    history.replaceState(null, '', location.pathname);
  }
}

export async function signOut(): Promise<void> {
  await auth().signOut({ scope: 'local' });
}

async function call(path: string, token: string | undefined, body?: unknown): Promise<any> {
  let res: Response;
  try {
    res = await fetch(base() + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { ...headers(token), 'content-type': 'application/json' },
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
    throw new ApiError(String(data?.message ?? res.status));
  }
  return data;
}

export async function rpc<T = any>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const s = await session();
  if (!s) throw new ApiError('not_signed_in');
  return call(`/rest/v1/rpc/${name}`, s.access_token, args);
}

export async function select<T = any>(query: string): Promise<T[]> {
  return call(`/rest/v1/${query}`, (await session())?.access_token);
}
