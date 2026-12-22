import { describe, it, expect } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  emptyCloudBackup,
  executeCloudCommand,
  readCloudState,
} from '../../src/services/cloud-account';
function mock(read: unknown, rpc: unknown, error: unknown = null) {
  return {
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: read, error }) }) }),
    }),
    rpc: async () => ({ data: rpc, error }),
  } as unknown as SupabaseClient;
}
describe('Pages Supabase 云端读写', () => {
  it('未创建快照的登录用户获得空账号数据，不生成库存', async () => {
    const r = await readCloudState('user', mock(null, null));
    expect(r.version).toBe(0);
    expect(r.backup.inventoryLots).toEqual([]);
  });
  it('执行既有业务逻辑后写入云端，成功才返回新版本', async () => {
    const before = { version: 0, epoch: 0, backup: emptyCloudBackup() };
    const r = await executeCloudCommand(
      before,
      'user',
      'toggleRoughIngredient',
      { ingredient: { name: '鸡蛋', ingredientId: 'egg' } },
      crypto.randomUUID(),
      mock(null, 1),
    );
    expect(r.state.version).toBe(1);
    expect(r.state.backup.roughIngredients[0].name).toBe('鸡蛋');
    expect(before.backup.roughIngredients).toEqual([]);
  });
  it('云端 CAS 冲突不会假装成功', async () => {
    const before = { version: 1, epoch: 0, backup: emptyCloudBackup() };
    await expect(
      executeCloudCommand(
        before,
        'user',
        'saveMode',
        { mode: 'fine' },
        crypto.randomUUID(),
        mock(null, null),
      ),
    ).rejects.toMatchObject({ code: 409 });
    expect(before.backup.preferredMode).toBe('rough');
  });
  it('缺少表或函数给出具体初始化提示', async () => {
    await expect(
      readCloudState('user', mock(null, null, { code: 'PGRST205', message: 'missing table' })),
    ).rejects.toThrow('supabase/schema.sql');
  });
  it('拒绝云端无效快照，未知不会自动变成空库存', async () => {
    await expect(
      readCloudState('user', mock({ payload: {}, revision: 2, data_epoch: 0 }, null)),
    ).rejects.toThrow('格式');
  });
  it('非法输入和旧库存修订不会发出保存请求', async () => {
    await expect(
      executeCloudCommand(
        { version: 0, epoch: 0, backup: emptyCloudBackup() },
        'user',
        'saveLot',
        { value: { quantityGrams: -2 } },
        crypto.randomUUID(),
        mock(null, 1),
      ),
    ).rejects.toThrow();
  });
});
