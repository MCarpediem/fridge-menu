import { db, initializeDatabase, hydrateAccountSnapshot, clearAccountMemory } from '../db/database';
import type { Backup } from './storage';
import { cloudAccountMode, getSupabase } from './supabase';
export interface AccountUser {
  id: string;
  username: string;
}
export interface AccountEnvelope {
  version: number;
  epoch: number;
  backup: Backup;
}
export interface AccountStatus {
  user: AccountUser | null;
  loading: boolean;
  error: string;
  syncing: boolean;
}
export const usesAccountServer = typeof window !== 'undefined';
let status: AccountStatus = { user: null, loading: true, error: '', syncing: false };
let version = -1,
  generation = 0;
let requestQueue: Promise<unknown> = Promise.resolve();
let startup: Promise<void> | undefined;
const listeners = new Set<() => void>();
const channel =
  typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined'
    ? new BroadcastChannel('shiwei-account-updates')
    : undefined;
if (channel)
  channel.onmessage = (event: MessageEvent) => {
    if (status.user && event.data?.userId === status.user.id) {
      if (event.data?.type === 'signed-out') void expire();
      else void refreshAccount();
    }
  };
export const getAccountStatus = () => status;
export function subscribeAccount(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
function update(patch: Partial<AccountStatus>) {
  status = { ...status, ...patch };
  for (const listener of listeners) listener();
}
export class AccountApiError extends Error {
  constructor(
    message: string,
    public code: number,
  ) {
    super(message);
  }
}
async function request<T>(path: string, method = 'GET', data?: unknown): Promise<T> {
  if (cloudAccountMode) {
    try {
      const { cloudRequest } = await import('./cloud-transport');
      return (await cloudRequest(path, data)) as T;
    } catch (e) {
      const code = (e as { code?: unknown })?.code;
      throw new AccountApiError(
        e instanceof Error ? e.message : '云端请求失败',
        typeof code === 'number' ? code : 0,
      );
    }
  }
  let response: Response;
  try {
    response = await fetch(`/api/${path}`, {
      method,
      credentials: 'same-origin',
      headers:
        data === undefined ? {} : { 'Content-Type': 'application/json', 'X-Shiwei-Request': '1' },
      body: data === undefined ? undefined : JSON.stringify(data),
      signal: AbortSignal.timeout(30000),
    });
  } catch {
    throw new AccountApiError('无法连接账号服务，请检查网络后重试。数据尚未确认保存。', 0);
  }
  const result = await response.json().catch(() => ({}));
  if (!response.ok)
    throw new AccountApiError(result.error || '账号服务暂时不可用，请重试', response.status);
  return result as T;
}
function serialized<T>(fn: () => Promise<T>): Promise<T> {
  const result = requestQueue.then(fn);
  requestQueue = result.catch(() => {});
  return result;
}
async function apply(envelope: AccountEnvelope, expected: number) {
  if (expected !== generation) return;
  await initializeDatabase();
  if (expected !== generation) return;
  await hydrateAccountSnapshot(envelope.backup, envelope.epoch);
  version = envelope.version;
}
async function expire() {
  generation++;
  version = -1;
  await clearAccountMemory();
  update({ user: null, syncing: false, loading: false, error: '登录已过期，请重新登录' });
}
export function startAccount(): Promise<void> {
  startup ??= (async () => {
    try {
      if (cloudAccountMode)
        getSupabase().auth.onAuthStateChange((event) => {
          if (event === 'SIGNED_OUT' && status.user) void expire();
        });
      const result = await request<{ user: AccountUser | null }>('auth/session');
      if (result.user) {
        const next = ++generation;
        const envelope = await request<AccountEnvelope>('state');
        await apply(envelope, next);
        update({ user: result.user, loading: false, error: '' });
      } else update({ loading: false });
    } catch (e) {
      update({ loading: false, error: e instanceof Error ? e.message : '账号服务连接失败' });
    }
  })();
  return startup;
}
export async function signIn(username: string, password: string, register: boolean) {
  return serialized(async () => {
    const result = await request<{
      user: AccountUser;
      state: AccountEnvelope;
      confirmationRequired?: boolean;
    }>(register ? 'auth/register' : 'auth/login', 'POST', { username, password });
    if (result.confirmationRequired) return { confirmationRequired: true };
    const next = ++generation;
    await apply(result.state, next);
    update({ user: result.user, loading: false, error: '' });
    return { confirmationRequired: false };
  });
}
export async function signOut() {
  return serialized(async () => {
    await request('auth/logout', 'POST', {});
    channel?.postMessage({ type: 'signed-out', userId: status.user?.id });
    generation++;
    version = -1;
    await clearAccountMemory();
    update({ user: null, loading: false, error: '' });
  });
}
export async function changePassword(currentPassword: string, newPassword: string) {
  await serialized(() => request('auth/password', 'POST', { currentPassword, newPassword }));
}
export async function refreshAccount() {
  return serialized(async () => {
    if (!status.user) return;
    const expected = generation;
    try {
      const envelope = await request<AccountEnvelope>('state');
      if (envelope.version !== version) await apply(envelope, expected);
      update({ error: '' });
    } catch (e) {
      if (e instanceof AccountApiError && e.code === 401) await expire();
      else update({ error: e instanceof Error ? e.message : '同步失败' });
    }
  });
}
export async function accountCommand<T = unknown>(command: string, args: unknown = {}): Promise<T> {
  return serialized(async () => {
    if (!status.user) throw new AccountApiError('请先登录', 401);
    const expected = generation;
    update({ syncing: true, error: '' });
    try {
      const result = await request<{ result: T; state: AccountEnvelope }>('command', 'POST', {
        command,
        args,
        version,
        requestId: crypto.randomUUID(),
      });
      await apply(result.state, expected);
      channel?.postMessage({
        type: 'updated',
        userId: status.user?.id,
        version: result.state.version,
      });
      return result.result;
    } catch (e) {
      if (e instanceof AccountApiError && e.code === 401) await expire();
      if (e instanceof AccountApiError && e.code === 409) {
        const envelope = await request<AccountEnvelope>('state');
        await apply(envelope, expected);
      }
      update({ error: e instanceof Error ? e.message : '保存失败' });
      throw e;
    } finally {
      update({ syncing: false });
    }
  });
}
export function isAccountDatabase(database: unknown) {
  return usesAccountServer && database === db;
}
export async function settleAccountWrites() {
  await requestQueue;
}
export async function accountBackup(): Promise<Backup> {
  return serialized(async () => {
    if (!status.user) throw new AccountApiError('请先登录', 401);
    const expected = generation;
    try {
      const envelope = await request<AccountEnvelope>('state');
      await apply(envelope, expected);
      return envelope.backup;
    } catch (e) {
      if (e instanceof AccountApiError && e.code === 401) await expire();
      throw e;
    }
  });
}
