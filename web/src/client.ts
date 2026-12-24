// Supported Supabase client. PKCE, persistence, refresh, callback parsing and
// sign-out are owned by @supabase/supabase-js rather than hand-written fetch/storage code.
import { createClient, type Session } from '@supabase/supabase-js';
import { explain } from './lib.ts';

declare global {
  interface Window { CODEFEST?: { supabaseUrl: string; anonKey: string } }
}

const config = () => window.CODEFEST ?? { supabaseUrl: '', anonKey: '' };
export const configured = (): boolean => Boolean(config().supabaseUrl && config().anonKey);

export class ApiError extends Error {
  code: string;
  constructor(code: string) {
    super(explain(code));
    this.name = 'ApiError';
    this.code = code;
  }
}

let client: ReturnType<typeof createClient> | null = null;
function supabase(): ReturnType<typeof createClient> {
  if (!configured()) throw new ApiError('not_configured');
  if (!client) {
    const { supabaseUrl, anonKey } = config();
    client = createClient(supabaseUrl, anonKey, {
      auth: {
        flowType: 'pkce',
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true,
      },
    });
  }
  return client;
}

function fail(error: { code?: string; message?: string }): never {
  // PostgREST wraps our allow-listed PL/pgSQL error code in SQLSTATE P0001.
  // Prefer that message only for P0001; all other provider errors stay generic.
  const code = error.code === 'P0001' ? error.message || 'other' : error.code || 'other';
  throw new ApiError(code);
}

const here = () => location.origin + location.pathname;

export async function session(): Promise<Session | null> {
  const { data, error } = await supabase().auth.getSession();
  if (error) fail(error);
  return data.session;
}

export async function signInWith(provider: 'google' | 'github'): Promise<void> {
  const { error } = await supabase().auth.signInWithOAuth({
    provider,
    options: { redirectTo: here(), queryParams: provider === 'google' ? { access_type: 'online' } : undefined },
  });
  if (error) fail(error);
}

export async function sendSignInLink(email: string): Promise<void> {
  const { error } = await supabase().auth.signInWithOtp({
    email,
    options: { emailRedirectTo: here(), shouldCreateUser: true },
  });
  if (error) fail(error);
}

/** The SDK detects and exchanges PKCE callback codes before this resolves. */
export async function finishSignIn(): Promise<void> {
  const params = new URLSearchParams(location.search);
  const hash = new URLSearchParams(location.hash.slice(1));
  const callbackError = params.get('error_description') ?? params.get('error') ??
    hash.get('error_description') ?? hash.get('error');
  if (callbackError) throw new ApiError(callbackError);
  const { error } = await supabase().auth.getSession();
  if (error) fail(error);
  if (params.has('code') || hash.has('access_token') || hash.has('error')) {
    history.replaceState(null, '', location.pathname);
  }
}

export async function signOut(): Promise<void> {
  const { error } = await supabase().auth.signOut();
  if (error) fail(error);
}

export async function rpc<T = any>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await (supabase() as any).rpc(name, args);
  if (error) fail(error);
  return data as T;
}

export async function select<T = any>(query: string): Promise<T[]> {
  const [table, raw = ''] = query.split('?');
  if (!table || !/^[a-z][a-z0-9_]*$/.test(table)) throw new ApiError('bad_request');
  const params = new URLSearchParams(raw);
  let request = supabase().from(table).select(params.get('select') ?? '*');
  const order = params.get('order');
  if (order) {
    const [column, direction] = order.split('.');
    if (!/^[a-z][a-z0-9_]*$/.test(column ?? '')) throw new ApiError('bad_request');
    request = request.order(column!, { ascending: direction !== 'desc' });
  }
  const { data, error } = await request;
  if (error) fail(error);
  return (data ?? []) as T[];
}
