import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { beforeEach, afterEach, describe, it, expect } from 'vitest';
import { FridgeDB, epoch } from '../../src/db/database';
import { recipeMap } from '../../src/data/catalog';
import { evaluate } from '../../src/domain/engine';
import { defaults, type Lot } from '../../src/domain/types';
import {
  completeMeal,
  createPlan,
  exportBackup,
  parseBackup,
  replaceBackup,
  saveLot,
  undoCompletion,
  mapCustomIngredient,
  deleteIngredientLots,
} from '../../src/services/storage';
let db: FridgeDB;
const conditions = { ...defaults, calories: null, maxMinutes: null };
const lot = (id: string, qty: number | null): Lot => ({
  id: crypto.randomUUID(),
  ingredientId: id,
  quantityGrams: qty,
  plannedUseDate: null,
  customName: '',
  revision: 0,
});
beforeEach(async () => {
  db = new FridgeDB(`test-${crypto.randomUUID()}`);
  await db.open();
});
afterEach(async () => {
  await db.delete();
});
async function plan(qty: number | null = 500) {
  await saveLot(lot('cooked-rice', qty), db);
  const lots = await db.inventoryLots.toArray(),
    e = await epoch(db);
  const menu = evaluate([recipeMap['rice-bowl']], conditions, lots, e).menu;
  return createPlan(menu, conditions, db);
}
describe('事务与备份', () => {
  it('从首页整类移除多个批次，不影响其他食材与历史计划', async () => {
    const savedPlan = await plan();
    const a = lot('beef', 300),
      b = lot('beef', null),
      keep = lot('egg', 100);
    await db.inventoryLots.bulkAdd([a, b, keep]);
    const oldEpoch = await epoch(db);
    await deleteIngredientLots('beef', '', [a, b], db);
    expect(await db.inventoryLots.bulkGet([a.id, b.id])).toEqual([undefined, undefined]);
    expect(await db.inventoryLots.get(keep.id)).toEqual(keep);
    expect(await db.mealPlans.get(savedPlan.id)).toEqual(savedPlan);
    expect(await epoch(db)).toBe(oldEpoch + 1);
  });
  it('整类删除遇到修改或新增批次时不部分删除，自定义名称与标准名称分开', async () => {
    const a = lot('beef', 300),
      b = lot('beef', 200);
    const custom = { ...lot('', 200), ingredientId: null, customName: '牛瘦肉' };
    await db.inventoryLots.bulkAdd([a, custom]);
    await db.inventoryLots.update(a.id, { revision: 1 });
    await expect(deleteIngredientLots('beef', '', [a], db)).rejects.toThrow('库存已变化');
    await db.inventoryLots.add(b);
    await expect(deleteIngredientLots('beef', '', [{ ...a, revision: 1 }], db)).rejects.toThrow(
      '库存已变化',
    );
    expect(await db.inventoryLots.count()).toBe(3);
    await deleteIngredientLots(null, '牛瘦肉', [custom], db);
    expect(await db.inventoryLots.count()).toBe(2);
    expect(await db.inventoryLots.get(a.id)).toBeDefined();
  });
  it('六人四菜加主食可保存计划并完成扣减，备份保留完整五道菜快照', async () => {
    const familyConditions = { ...defaults, servings: 6, calories: null, maxMinutes: null };
    const group = ['rice-bowl', 'tomato-egg', 'home-tofu', 'garlic-broccoli', 'stir-cabbage'].map(
      (id) => recipeMap[id],
    );
    const demand = evaluate(group, familyConditions, [], 0).menu.requirements;
    for (const [id, grams] of Object.entries(demand))
      await saveLot(lot(id, Math.ceil(grams) + 100), db);
    const e = await epoch(db),
      result = evaluate(group, familyConditions, await db.inventoryLots.toArray(), e);
    expect(result.errors).toEqual([]);
    const p = await createPlan(result.menu, familyConditions, db);
    await completeMeal(
      p.id,
      Object.entries(demand).map(([ingredientId, actual]) => ({
        ingredientId,
        actual: Math.round(actual * 10) / 10,
        purchased: 0,
        unknown: 'remaining' as const,
      })),
      e,
      db,
    );
    const backup = await exportBackup(db);
    const restored = await parseBackup({
      size: JSON.stringify(backup).length,
      text: async () => JSON.stringify(backup),
    });
    expect(restored.mealPlans[0].snapshot.recipes).toHaveLength(5);
    expect(restored.mealPlans[0].status).toBe('completed');
    expect(restored.mealPlans[0].snapshot.conditions.servings).toBe(6);
  });
  it('旧豆角批次确认映射后保留已知和未知数量、日期，revision 逐批递增', async () => {
    const a = {
        ...lot('', 500),
        ingredientId: null,
        customName: '豆角',
        revision: 3,
        plannedUseDate: '2099-01-01',
      },
      b = { ...lot('', null), ingredientId: null, customName: '豆角', revision: 1 };
    await db.inventoryLots.bulkAdd([a, b]);
    await mapCustomIngredient(
      '豆角',
      'beans',
      [a, b].map((l) => ({ id: l.id, revision: l.revision })),
      db,
    );
    expect(await db.inventoryLots.get(a.id)).toEqual({
      ...a,
      ingredientId: 'beans',
      customName: '',
      revision: 4,
    });
    expect(await db.inventoryLots.get(b.id)).toEqual({
      ...b,
      ingredientId: 'beans',
      customName: '',
      revision: 2,
    });
  });
  it('旧名称映射遇到并发修改时整笔回滚', async () => {
    const a = { ...lot('', 500), ingredientId: null, customName: '豆角', revision: 3 };
    await db.inventoryLots.add(a);
    await db.inventoryLots.update(a.id, { revision: 4, quantityGrams: 600 });
    await expect(
      mapCustomIngredient('豆角', 'beans', [{ id: a.id, revision: 3 }], db),
    ).rejects.toThrow('库存已变化');
    expect((await db.inventoryLots.get(a.id))?.ingredientId).toBeNull();
    expect((await db.inventoryLots.get(a.id))?.quantityGrams).toBe(600);
  });
  it('显式从精细库存建立粗略清单，保留全部库存数量、日期和原筛选条件', async () => {
    const { useInventoryForRough } = await import('../../src/services/rough');
    const inputs = [
      lot('chicken', 300),
      lot('lettuce', null),
      { ...lot('egg', 200), plannedUseDate: '2000-01-01' },
      lot('oil', 200),
    ];
    await db.inventoryLots.bulkAdd(inputs);
    await db.settings.put({ ...defaults, servings: 2 });
    await db.roughIngredients.add({ id: 'old', name: '旧清单项', ingredientId: null });
    await db.meta.put({ key: 'uiMode', value: 1 });
    const before = await db.inventoryLots.toArray();
    const list = await useInventoryForRough(db);
    expect(list.map((i) => i.ingredientId).sort()).toEqual(['chicken', 'lettuce']);
    expect(await db.inventoryLots.toArray()).toEqual(before);
    expect((await db.settings.get('preferences'))?.servings).toBe(2);
    expect((await db.meta.get('uiMode'))?.value).toBe(0);
    expect(await db.roughIngredients.count()).toBe(2);
  });
  it('粗略整餐的多菜来源、食材覆盖和缺料快照完整备份往返', async () => {
    const { recommendRoughMenus } = await import('../../src/domain/rough-menus');
    const menu = recommendRoughMenus(
      ['chicken', 'egg', 'lettuce', 'pepper', 'potato'].map((id) => ({
        id,
        name: id,
        ingredientId: id,
      })),
    ).menus[0];
    await db.roughMeals.add({
      id: 'multi-plan',
      recipe: menu.recipes[0],
      menu,
      status: 'planned',
      createdAt: new Date().toISOString(),
    });
    await db.favorites.add({
      id: `rough-menu:${menu.id}`,
      recipeIds: menu.recipes.map((r) => r.id),
      servings: 1,
      createdAt: new Date().toISOString(),
      sourceMenu: menu,
    });
    const data = await exportBackup(db);
    await db.roughMeals.clear();
    await db.favorites.clear();
    await replaceBackup(
      await parseBackup({
        size: JSON.stringify(data).length,
        text: async () => JSON.stringify(data),
      }),
      db,
    );
    expect((await db.roughMeals.get('multi-plan'))?.menu).toEqual(menu);
    expect((await db.favorites.toArray())[0].sourceMenu?.recipes).toHaveLength(menu.recipes.length);
  });
  it('数据库从 v1 升级到 v2 保留原有精细库存', async () => {
    const name = `upgrade-${crypto.randomUUID()}`,
      old = new Dexie(name);
    old.version(1).stores({
      inventoryLots: 'id, ingredientId, plannedUseDate',
      settings: 'id',
      mealPlans: 'id, status, createdAt',
      favorites: 'id, createdAt',
      inventoryOperations: 'id, planId, &reversalOf',
      meta: 'key',
    });
    await old.open();
    const saved = lot('egg', 250);
    await old.table('inventoryLots').add(saved);
    old.close();
    const upgraded = new FridgeDB(name);
    try {
      await upgraded.open();
      expect((await upgraded.inventoryLots.get(saved.id))?.quantityGrams).toBe(250);
      expect(await upgraded.roughIngredients.count()).toBe(0);
    } finally {
      await upgraded.delete();
    }
  });
  it('旧格式备份迁移为空粗略清单，不改变原精细数据', async () => {
    await plan();
    const current = await exportBackup(db);
    const { roughIngredients, roughMeals, preferredMode, ...old } = current;
    const json = JSON.stringify({ ...old, formatVersion: 1 });
    const parsed = await parseBackup({ size: json.length, text: async () => json });
    expect(parsed.roughIngredients).toEqual([]);
    expect(parsed.roughMeals).toEqual([]);
    await replaceBackup(parsed, db);
    expect(await db.inventoryLots.count()).toBe(1);
    expect(await db.mealPlans.count()).toBe(1);
  });
  it('粗略清单、做饭快照、来源收藏和模式可完整备份往返', async () => {
    const { sourceRecipeMap } = await import('../../src/domain/retrieval');
    const recipe = sourceRecipeMap['howtocook:西红柿炒鸡蛋'];
    await db.roughIngredients.add({ id: 'egg', name: '鸡蛋', ingredientId: 'egg' });
    await db.roughMeals.add({
      id: 'rough-test',
      recipe,
      status: 'completed',
      createdAt: new Date().toISOString(),
      completedAt: new Date().toISOString(),
    });
    await db.favorites.add({
      id: 'source:' + recipe.id,
      recipeIds: [recipe.id],
      servings: 1,
      createdAt: new Date().toISOString(),
      sourceRecipe: recipe,
    });
    await db.meta.put({ key: 'uiMode', value: 1 });
    const backup = await exportBackup(db);
    await db.roughIngredients.clear();
    await db.roughMeals.clear();
    await db.favorites.clear();
    await replaceBackup(backup, db);
    expect(await db.roughIngredients.count()).toBe(1);
    expect((await db.roughMeals.get('rough-test'))?.recipe.steps).toEqual(recipe.steps);
    expect((await db.favorites.toArray())[0].sourceRecipe?.source).toEqual(recipe.source);
    expect((await db.meta.get('uiMode'))?.value).toBe(1);
  });
  it('手动指定批次优先，剩余量由其他批次自动分配', async () => {
    const p = await plan();
    const second = lot('cooked-rice', 300);
    await saveLot(second, db);
    await completeMeal(
      p.id,
      [
        {
          ingredientId: 'cooked-rice',
          actual: 220,
          purchased: 0,
          unknown: 'remaining',
          allocations: [{ lotId: second.id, grams: 200 }],
        },
      ],
      await epoch(db),
      db,
    );
    expect((await db.inventoryLots.get(second.id))?.quantityGrams).toBe(100);
    expect((await db.inventoryLots.toArray()).find((l) => l.id !== second.id)?.quantityGrams).toBe(
      480,
    );
    const done = await db.mealPlans.get(p.id);
    expect(done?.actualUsage?.[0].actual).toBe(220);
    expect(done?.actualKcal).toBeCloseTo(255.2);
  });
  it('批次超额分配整体回滚', async () => {
    const p = await plan();
    const l = (await db.inventoryLots.toArray())[0];
    await expect(
      completeMeal(
        p.id,
        [
          {
            ingredientId: 'cooked-rice',
            actual: 220,
            purchased: 0,
            unknown: 'remaining',
            allocations: [{ lotId: l.id, grams: 600 }],
          },
        ],
        await epoch(db),
        db,
      ),
    ).rejects.toThrow('批次分配');
    expect((await db.inventoryLots.get(l.id))?.quantityGrams).toBe(500);
  });
  it('撤销已删除批次仅恢复本次消耗量', async () => {
    const p = await plan();
    const op = await completeMeal(
      p.id,
      [{ ingredientId: 'cooked-rice', actual: 220, purchased: 0, unknown: 'remaining' }],
      await epoch(db),
      db,
    );
    await db.inventoryLots.clear();
    await undoCompletion(op.id, db);
    expect((await db.inventoryLots.toArray())[0].quantityGrams).toBe(220);
  });
  it('补买量作为新增库存保留，撤销只反转本次消耗', async () => {
    const p = await plan();
    const op = await completeMeal(
      p.id,
      [{ ingredientId: 'cooked-rice', actual: 700, purchased: 300, unknown: 'remaining' }],
      await epoch(db),
      db,
    );
    expect(
      (await db.inventoryLots.toArray()).reduce((sum, l) => sum + (l.quantityGrams || 0), 0),
    ).toBe(100);
    await undoCompletion(op.id, db);
    expect(
      (await db.inventoryLots.toArray()).reduce((sum, l) => sum + (l.quantityGrams || 0), 0),
    ).toBe(800);
  });
  it('两个数据库连接并发完成同一计划仍然只扣一次', async () => {
    const p = await plan(),
      other = new FridgeDB(db.name);
    await other.open();
    try {
      const e = await epoch(db),
        usages = [
          { ingredientId: 'cooked-rice', actual: 220, purchased: 0, unknown: 'remaining' as const },
        ];
      await Promise.all([completeMeal(p.id, usages, e, db), completeMeal(p.id, usages, e, other)]);
      expect((await db.inventoryLots.toArray())[0].quantityGrams).toBe(280);
      expect(await db.inventoryOperations.count()).toBe(1);
    } finally {
      other.close();
    }
  });
  it('保存后重开数据库仍在，编辑需匹配 revision', async () => {
    const original = lot('egg', 100);
    await saveLot(original, db);
    db.close();
    await db.open();
    expect((await db.inventoryLots.get(original.id))?.quantityGrams).toBe(100);
    await expect(saveLot({ ...original, quantityGrams: 200 }, db)).rejects.toThrow('修改');
  });
  it('保存计划不扣库存，重复与并发完成只扣一次', async () => {
    const p = await plan();
    expect((await db.inventoryLots.toArray())[0].quantityGrams).toBe(500);
    const e = await epoch(db),
      usage = [
        { ingredientId: 'cooked-rice', actual: 220, purchased: 0, unknown: 'remaining' as const },
      ];
    await Promise.all([completeMeal(p.id, usage, e, db), completeMeal(p.id, usage, e, db)]);
    expect((await db.inventoryLots.toArray())[0].quantityGrams).toBe(280);
    expect(await db.inventoryOperations.count()).toBe(1);
  });
  it('库存不足时事务回滚，包括补买记录', async () => {
    const p = await plan();
    await expect(
      completeMeal(
        p.id,
        [{ ingredientId: 'cooked-rice', actual: 1000, purchased: 10, unknown: 'remaining' }],
        await epoch(db),
        db,
      ),
    ).rejects.toThrow('库存不足');
    expect(await db.inventoryLots.count()).toBe(1);
    expect((await db.inventoryLots.toArray())[0].quantityGrams).toBe(500);
    expect((await db.mealPlans.get(p.id))?.status).toBe('planned');
    expect(await db.inventoryOperations.count()).toBe(0);
  });
  it('最新库存 revision/epoch 变化会阻止完成', async () => {
    const p = await plan(),
      e = await epoch(db);
    const l = (await db.inventoryLots.toArray())[0];
    await saveLot({ ...l, quantityGrams: 300 }, db);
    await expect(
      completeMeal(
        p.id,
        [{ ingredientId: 'cooked-rice', actual: 220, purchased: 0, unknown: 'remaining' }],
        e,
        db,
      ),
    ).rejects.toThrow('库存已修改');
  });
  it('撤销按增量恢复，后续修改保留，重复撤销无影响', async () => {
    const p = await plan();
    const op = await completeMeal(
      p.id,
      [{ ingredientId: 'cooked-rice', actual: 220, purchased: 0, unknown: 'remaining' }],
      await epoch(db),
      db,
    );
    const l = (await db.inventoryLots.toArray())[0];
    await saveLot({ ...l, quantityGrams: 380 }, db);
    await undoCompletion(op.id, db);
    await undoCompletion(op.id, db);
    expect((await db.inventoryLots.toArray())[0].quantityGrams).toBe(600);
    expect((await db.mealPlans.get(p.id))?.status).toBe('cancelled');
  });
  it('未知数量选择仍有，保持未知，不伪造余量', async () => {
    const p = await plan(null);
    await completeMeal(
      p.id,
      [{ ingredientId: 'cooked-rice', actual: 220, purchased: 0, unknown: 'remaining' }],
      await epoch(db),
      db,
    );
    expect((await db.inventoryLots.toArray())[0].quantityGrams).toBeNull();
  });
  it('未知量补录实际库存后可准确扣减', async () => {
    const p = await plan(null);
    const op = await completeMeal(
      p.id,
      [{ ingredientId: 'cooked-rice', actual: 220, purchased: 0, unknown: 300 }],
      await epoch(db),
      db,
    );
    expect((await db.inventoryLots.toArray())[0].quantityGrams).toBe(80);
    await undoCompletion(op.id, db);
    expect((await db.inventoryLots.toArray())[0].quantityGrams).toBeNull();
  });
  it('未知量后续修改时撤销原子失败，保留最新值', async () => {
    const p = await plan(null);
    const op = await completeMeal(
      p.id,
      [{ ingredientId: 'cooked-rice', actual: 220, purchased: 0, unknown: 'usedup' }],
      await epoch(db),
      db,
    );
    const l = (await db.inventoryLots.toArray())[0];
    await saveLot({ ...l, quantityGrams: 100 }, db);
    await expect(undoCompletion(op.id, db)).rejects.toThrow('后来有修改');
    expect((await db.inventoryLots.toArray())[0].quantityGrams).toBe(100);
  });
  it('导出导入完整往返，解析预览不写数据库', async () => {
    const p = await plan();
    await completeMeal(
      p.id,
      [{ ingredientId: 'cooked-rice', actual: 220, purchased: 0, unknown: 'remaining' }],
      await epoch(db),
      db,
    );
    const data = await exportBackup(db),
      text = JSON.stringify(data),
      parsed = await parseBackup({ size: text.length, text: async () => text });
    expect(await db.mealPlans.count()).toBe(1);
    await replaceBackup(parsed, db);
    expect((await db.mealPlans.get(p.id))?.snapshot).toEqual(data.mealPlans[0].snapshot);
    expect(await db.inventoryOperations.count()).toBe(1);
  });
  it('非法、过大、未来版本或重复 ID 导入不破坏已有数据', async () => {
    await plan();
    const data = await exportBackup(db);
    for (const bad of [
      { ...data, formatVersion: 99 },
      { ...data, inventoryLots: [...data.inventoryLots, ...data.inventoryLots] },
    ])
      await expect(
        parseBackup({ size: 100, text: async () => JSON.stringify(bad) }),
      ).rejects.toThrow();
    await expect(parseBackup({ size: 11 * 1024 * 1024, text: async () => '' })).rejects.toThrow(
      '10 MB',
    );
    expect(await db.inventoryLots.count()).toBe(1);
  });
  it('未知食材导入降级为自定义记录', async () => {
    const data = await exportBackup(db);
    data.inventoryLots = [lot('future-ingredient', 100)];
    const text = JSON.stringify(data);
    const parsed = await parseBackup({ size: text.length, text: async () => text });
    expect(parsed.inventoryLots[0].ingredientId).toBeNull();
    expect(parsed.inventoryLots[0].customName).toContain('待映射');
  });
});
