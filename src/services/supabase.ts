import { createClient, type SupabaseClient } from '@supabase/supabase-js';
export const cloudAccountMode =
  typeof window !== 'undefined' && import.meta.env.VITE_ACCOUNT_PROVIDER !== 'local-api';
const url = import.meta.env?.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env?.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;
export const supabaseConfigured = Boolean(url && key);
const memory = new Map<string, string>();
// Only the identity provider session uses this adapter; never business data.
const authStorage = {
  getItem(name: string) {
    try {
      return localStorage.getItem(name) ?? memory.get(name) ?? null;
    } catch {
      return memory.get(name) ?? null;
    }
  },
  setItem(name: string, value: string) {
    memory.set(name, value);
    try {
      localStorage.setItem(name, value);
    } catch {
      /* Session survives until this page closes. */
    }
  },
  removeItem(name: string) {
    memory.delete(name);
    try {
      localStorage.removeItem(name);
    } catch {
      /* no persistent session */
    }
  },
};
let client: SupabaseClient | undefined;
export function getSupabase() {
  if (!supabaseConfigured) throw Error('尚未配置 Supabase 账号服务，请先完成部署配置。');
  client ??= createClient(url!, key!, {
    auth: {
      storage: authStorage,
      storageKey: 'shiwei-auth-session',
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: true,
    },
    global: {
      fetch: (input, init) =>
        fetch(input, { ...init, signal: init?.signal || AbortSignal.timeout(30000) }),
    },
  });
  return client;
}
