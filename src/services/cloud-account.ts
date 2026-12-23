import type { SupabaseClient, User } from '@supabase/supabase-js';
import { getSupabase } from './supabase';
import { createMemoryDatabase, hydrateAccountSnapshot, epoch } from '../db/database';
import { exportBackup, parseBackup, type Backup } from './storage';
import { executeCommand, commandEnvelopeSchema } from './commands';
import { defaults } from '../domain/types';
import { catalogVersion } from '../data/catalog';
import type { AccountEnvelope, AccountUser } from './account-api';
export class CloudAccountError extends Error {
  constructor(
    message: string,
    public code: number,
  ) {
    super(message);
  }
}
export function cloudUser(user: User): AccountUser {
  return { id: user.id, username: user.email || user.id };
}
function handle(error: { message: string; code?: string; status?: number }): never {
  if (
    error.code === 'PGRST205' ||
    error.code === '42P01' ||
    error.code === 'PGRST202' ||
    error.code === '42883'
  )
    throw new CloudAccountError(
      '拾味云端数据表尚未初始化，请在 Supabase 执行 supabase/schema.sql。',
      503,
    );
  if (error.status === 401 || error.code === 'PGRST301' || error.code === 'bad_jwt')
    throw new CloudAccountError('登录已过期，请重新登录', 401);
  throw new CloudAccountError(error.message || '云端请求失败，请重试', error.status || 400);
}
export function emptyCloudBackup(): Backup {
  return {
    applicationId: 'fridge-menu',
    formatVersion: 2,
    catalogVersion,
    exportedAt: new Date().toISOString(),
    inventoryLots: [],
    settings: defaults,
    mealPlans: [],
    favorites: [],
    inventoryOperations: [],
    roughIngredients: [],
    roughMeals: [],
    ingredientUsage: {},
    preferredMode: 'rough',
  };
}
export async function readCloudState(
  userId: string,
  client: SupabaseClient = getSupabase(),
): Promise<AccountEnvelope> {
  const { data, error } = await client
    .from('shiwei_snapshots')
    .select('payload,revision,data_epoch')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) handle(error);
  if (!data) return { version: 0, epoch: 0, backup: emptyCloudBackup() };
  const text = JSON.stringify(data.payload);
  const backup = await parseBackup({ size: new Blob([text]).size, text: async () => text });
  return { version: Number(data.revision), epoch: Number(data.data_epoch), backup };
}
export async function executeCloudCommand<T>(
  envelope: AccountEnvelope,
  userId: string,
  command: string,
  args: unknown,
  requestId: string,
  client: SupabaseClient = getSupabase(),
): Promise<{ result: T; state: AccountEnvelope }> {
  const input = commandEnvelopeSchema.parse({
    command,
    args,
    requestId,
    version: envelope.version,
  });
  const work = await createMemoryDatabase(`shiwei-cloud-command-${requestId}`);
  try {
    await hydrateAccountSnapshot(envelope.backup, envelope.epoch, work);
    const result = await executeCommand(input.command, input.args, work);
    const backup = await exportBackup(work),
      dataEpoch = await epoch(work);
    const serialized = JSON.stringify(backup);
    await parseBackup({ size: new Blob([serialized]).size, text: async () => serialized });
    const { data, error } = await client.rpc('save_shiwei_snapshot', {
      p_payload: backup,
      p_expected_revision: envelope.version,
      p_data_epoch: dataEpoch,
      p_request_id: requestId,
    });
    if (error) handle(error);
    if (data === null)
      throw new CloudAccountError('其他设备已更新数据，已为你刷新，请核对后重试', 409);
    // auth.uid() and the atomic revision comparison run inside PostgreSQL.
    return { result: result as T, state: { backup, epoch: dataEpoch, version: Number(data) } };
  } finally {
    work.close();
  }
}
