import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FridgeDB, hydrateAccountSnapshot } from '../../src/db/database';
import {
  toggleRoughIngredient,
  resetRoughIngredients,
  restoreRoughIngredients,
} from '../../src/services/rough';
import { readIngredientUsage } from '../../src/services/ingredient-usage';
import {
  deleteIngredientLots,
  exportBackup,
  parseBackup,
  resetInventory,
  restoreRemovedInventory,
  saveLot,
} from '../../src/services/storage';
import type { Lot } from '../../src/domain/types';

let db: FridgeDB;
beforeEach(async () => {
  db = new FridgeDB(crypto.randomUUID());
  await db.open();
});
afterEach(async () => {
  await db.delete();
});
const lot = (id: string, ingredientId = 'beef'): Lot => ({
  id,
  ingredientId,
  customName: '',
  quantityGrams: null,
  plannedUseDate: null,
  revision: 0,
});
describe('常选习惯与可撤销的食材重置', () => {
  it('粗略重置可撤销，保留习惯、精细库存和偏好，旧快照不覆盖新的清单', async () => {
    await saveLot(lot('beef'), db);
    await toggleRoughIngredient({ name: '鸡蛋', ingredientId: 'egg' }, db);
    const before = await exportBackup(db);
    const removed = await resetRoughIngredients(before.roughIngredients, db);
    expect(await db.roughIngredients.count()).toBe(0);
    const after = await exportBackup(db);
    expect(after.inventoryLots).toEqual(before.inventoryLots);
    expect(after.settings).toEqual(before.settings);
    expect(after.ingredientUsage).toEqual(before.ingredientUsage);
    await restoreRoughIngredients(removed, db);
    expect(await db.roughIngredients.toArray()).toEqual(before.roughIngredients);
    await toggleRoughIngredient({ name: '番茄', ingredientId: 'tomato' }, db);
    await expect(resetRoughIngredients(before.roughIngredients, db)).rejects.toThrow('清单已变化');
    await expect(restoreRoughIngredients(removed, db)).rejects.toThrow('已选择新的食材');
    expect(await db.roughIngredients.count()).toBe(2);
  });
  it('新录入拒绝组合与品牌杂项，旧重复项可一次移除且不增加习惯次数', async () => {
    for (const name of ['葱、姜', '配菜', '厨房纸', '李大厨牌子的炒菜料']) {
      await expect(toggleRoughIngredient({ name, ingredientId: null }, db)).rejects.toThrow(
        '一种具体食材',
      );
      await expect(
        saveLot({ ...lot(name), ingredientId: null, customName: name }, db),
      ).rejects.toThrow('一种具体食材');
    }
    await db.roughIngredients.bulkAdd([
      { id: 'source:内脂豆腐', name: '内脂豆腐', ingredientId: 'source:内脂豆腐' },
      { id: 'source:内酯豆腐', name: '内酯豆腐', ingredientId: 'source:内酯豆腐' },
    ]);
    await toggleRoughIngredient({ name: '内酯豆腐', ingredientId: 'source:内酯豆腐' }, db);
    expect(await db.roughIngredients.count()).toBe(0);
    expect(await readIngredientUsage(db)).toEqual({});
    await toggleRoughIngredient({ name: '内脂豆腐', ingredientId: 'source:内脂豆腐' }, db);
    expect((await db.roughIngredients.toArray())[0]).toEqual({
      id: 'source:内酯豆腐',
      name: '内酯豆腐',
      ingredientId: 'source:内酯豆腐',
    });
  });
  it('仅实际加入时增加次数，移除与编辑数量不增加次数', async () => {
    const value = { name: '生菜', ingredientId: 'lettuce' };
    await toggleRoughIngredient(value, db);
    await toggleRoughIngredient(value, db);
    await toggleRoughIngredient(value, db);
    expect((await readIngredientUsage(db)).lettuce).toBe(2);
    const beef = lot('b');
    await saveLot(beef, db);
    await saveLot({ ...beef, revision: 1, quantityGrams: 500 }, db);
    expect((await readIngredientUsage(db)).beef).toBe(1);
    await saveLot(lot('b2'), db);
    expect((await readIngredientUsage(db)).beef).toBe(2);
  });
  it('习惯在账号快照和备份中往返，旧备份默认空习惯', async () => {
    await toggleRoughIngredient({ name: '虾仁', ingredientId: 'shrimp' }, db);
    const backup = await exportBackup(db);
    const parsed = await parseBackup({ size: 5000, text: async () => JSON.stringify(backup) });
    expect(parsed.ingredientUsage.shrimp).toBe(1);
    await hydrateAccountSnapshot(parsed, 3, db);
    expect(await readIngredientUsage(db)).toEqual({ shrimp: 1 });
    const { ingredientUsage, ...old } = backup;
    const legacy = await parseBackup({ size: 5000, text: async () => JSON.stringify(old) });
    await hydrateAccountSnapshot(legacy, 4, db);
    expect(await readIngredientUsage(db)).toEqual({});
  });
  it('直接移除与全量重置均可撤销，保留粗略清单、偏好与历史', async () => {
    await saveLot(lot('beef'), db);
    await saveLot(lot('egg', 'egg'), db);
    await toggleRoughIngredient({ name: '生菜', ingredientId: 'lettuce' }, db);
    const backup = await exportBackup(db);
    const removed = await deleteIngredientLots('beef', '', [{ id: 'beef', revision: 1 }], db);
    expect(await db.inventoryLots.count()).toBe(1);
    await restoreRemovedInventory(removed.lots, removed.epoch, db);
    expect(await db.inventoryLots.count()).toBe(2);
    const cleared = await resetInventory(await db.inventoryLots.toArray(), db);
    expect(await db.inventoryLots.count()).toBe(0);
    expect(await db.roughIngredients.count()).toBe(1);
    expect(await readIngredientUsage(db)).toEqual(backup.ingredientUsage);
    expect((await exportBackup(db)).settings).toEqual(backup.settings);
    await restoreRemovedInventory(cleared.lots, cleared.epoch, db);
    expect(await db.inventoryLots.count()).toBe(2);
    await expect(restoreRemovedInventory(cleared.lots, cleared.epoch, db)).rejects.toThrow(
      '库存已再次修改',
    );
  });
  it('并发修改阻止旧清单重置与覆盖其他变更的撤销', async () => {
    await db.inventoryLots.add(lot('old'));
    const before = await db.inventoryLots.toArray();
    await saveLot(lot('new', 'egg'), db);
    await expect(resetInventory(before, db)).rejects.toThrow('库存已变化');
    expect(await db.inventoryLots.count()).toBe(2);
    const cleared = await resetInventory(await db.inventoryLots.toArray(), db);
    await saveLot(lot('another', 'tofu'), db);
    await expect(restoreRemovedInventory(cleared.lots, cleared.epoch, db)).rejects.toThrow(
      '库存已再次修改',
    );
    expect((await db.inventoryLots.toArray()).map((l) => l.id)).toEqual(['another']);
  });
});
