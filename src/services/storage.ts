import { db, bump, epoch, type FridgeDB } from '../db/database';
import {
  backupSchema,
  conditionsSchema,
  lotSchema,
  quantity,
  settingsSchema,
} from '../data/schema';
import {
  catalogVersion,
  ingredientMap,
  recipeMap,
  selectableIngredientMap,
  canonicalIngredientId,
} from '../data/catalog';
import { evaluate } from '../domain/engine';
import { accountCommand, isAccountDatabase, accountBackup } from './account-api';
import { isIngredientName } from '../data/ingredient-names';
import {
  recordIngredientSelection,
  readIngredientUsage,
  writeIngredientUsage,
} from './ingredient-usage';
import {
  defaults,
  localDate,
  type Conditions,
  type Lot,
  type Menu,
  type Operation,
  type Plan,
} from '../domain/types';
export async function saveLot(value: Lot, database = db) {
  if (isAccountDatabase(database)) return accountCommand('saveLot', { value });
  const lot = lotSchema.parse(value);
  await database.transaction('rw', database.inventoryLots, database.meta, async () => {
    const current = await database.inventoryLots.get(lot.id);
    if (
      (!current || current.ingredientId !== lot.ingredientId) &&
      lot.ingredientId &&
      !selectableIngredientMap[canonicalIngredientId(lot.ingredientId)]
    )
      throw Error('这个旧食材选项未通过审校，请从食材列表重新选择');
    if (
      (!current ||
        current.ingredientId !== lot.ingredientId ||
        current.customName !== lot.customName) &&
      !isIngredientName(ingredientMap[lot.ingredientId || '']?.name || lot.customName)
    )
      throw Error('请每次选择一种具体食材，不填写组合、品牌调料、厨具或说明文字');
    if (current && current.revision !== lot.revision)
      throw Error('食材已在其他页面修改，请重新打开核对');
    await database.inventoryLots.put({ ...lot, revision: lot.revision + 1 });
    if (
      lot.quantityGrams !== 0 &&
      (!current ||
        current.ingredientId !== lot.ingredientId ||
        current.customName !== lot.customName)
    )
      await recordIngredientSelection(
        {
          ingredientId: lot.ingredientId,
          name: ingredientMap[lot.ingredientId || '']?.name || lot.customName,
        },
        database,
      );
    await bump(database);
  });
}
export async function deleteLot(id: string, database = db) {
  if (isAccountDatabase(database)) return accountCommand('deleteLot', { id });
  await database.transaction('rw', database.inventoryLots, database.meta, async () => {
    await database.inventoryLots.delete(id);
    await bump(database);
  });
}
export async function deleteIngredientLots(
  ingredientId: string | null,
  customName: string,
  expected: { id: string; revision: number }[],
  database = db,
) {
  if (isAccountDatabase(database))
    return accountCommand<{ lots: Lot[]; epoch: number }>('deleteIngredientLots', {
      ingredientId,
      customName,
      expected,
    });
  return database.transaction('rw', database.inventoryLots, database.meta, async () => {
    const lots = (await database.inventoryLots.toArray()).filter((l) =>
      ingredientId !== null
        ? l.ingredientId === ingredientId
        : l.ingredientId === null && l.customName === customName,
    );
    if (
      !lots.length ||
      lots.length !== expected.length ||
      new Set(expected.map((l) => l.id)).size !== expected.length ||
      lots.some((l) => !expected.some((e) => e.id === l.id && e.revision === l.revision))
    )
      throw Error('库存已变化，请重新核对后移除');
    await database.inventoryLots.bulkDelete(lots.map((l) => l.id));
    await bump(database);
    return { lots, epoch: await epoch(database) };
  });
}
export async function resetInventory(expected: { id: string; revision: number }[], database = db) {
  if (isAccountDatabase(database))
    return accountCommand<{ lots: Lot[]; epoch: number }>('resetInventory', { expected });
  return database.transaction('rw', database.inventoryLots, database.meta, async () => {
    const lots = await database.inventoryLots.toArray();
    if (
      lots.length !== expected.length ||
      new Set(expected.map((l) => l.id)).size !== expected.length ||
      lots.some((l) => !expected.some((e) => l.id === e.id && l.revision === e.revision))
    )
      throw Error('库存已变化，请重新核对后重置');
    await database.inventoryLots.clear();
    await bump(database);
    return { lots, epoch: await epoch(database) };
  });
}
export async function restoreRemovedInventory(lots: Lot[], expectedEpoch: number, database = db) {
  if (isAccountDatabase(database))
    return accountCommand('restoreRemovedInventory', { lots, expectedEpoch });
  const clean = lotSchema.array().min(1).max(20000).parse(lots);
  return database.transaction('rw', database.inventoryLots, database.meta, async () => {
    if (
      (await epoch(database)) !== expectedEpoch ||
      new Set(clean.map((l) => l.id)).size !== clean.length ||
      (await database.inventoryLots.bulkGet(clean.map((l) => l.id))).some(Boolean)
    )
      throw Error('库存已再次修改，请在管理页重新添加');
    await database.inventoryLots.bulkAdd(clean.map((l) => ({ ...l, revision: l.revision + 1 })));
    await bump(database);
  });
}
export async function mapCustomIngredient(
  name: string,
  ingredientId: string,
  expected: { id: string; revision: number }[],
  database = db,
) {
  if (isAccountDatabase(database))
    return accountCommand('mapCustomIngredient', { name, ingredientId, expected });
  if (!ingredientMap[ingredientId]) throw Error('请选择标准食材');
  await database.transaction('rw', database.inventoryLots, database.meta, async () => {
    const lots = (await database.inventoryLots.toArray()).filter(
      (l) => l.ingredientId === null && l.customName === name,
    );
    if (
      !lots.length ||
      lots.length !== expected.length ||
      lots.some((l) => !expected.some((e) => e.id === l.id && e.revision === l.revision))
    )
      throw Error('库存已变化，请重新核对后映射');
    for (const lot of lots)
      await database.inventoryLots.put({
        ...lot,
        ingredientId,
        customName: '',
        revision: lot.revision + 1,
      });
    await bump(database);
  });
}
export async function saveSettings(c: Conditions, database = db) {
  if (isAccountDatabase(database)) return accountCommand('saveSettings', { conditions: c });
  const settings = settingsSchema.parse({ ...c, id: 'preferences' });
  await database.transaction('rw', database.settings, database.meta, async () => {
    await database.settings.put(settings);
    await bump(database);
  });
}
export async function createPlan(menu: Menu, c: Conditions, database = db): Promise<Plan> {
  if (isAccountDatabase(database))
    return accountCommand<Plan>('createPlan', { menu, conditions: c });
  return database.transaction(
    'rw',
    database.mealPlans,
    database.inventoryLots,
    database.meta,
    async () => {
      if (
        menu.epoch !== (await epoch(database)) ||
        menu.catalogVersion !== catalogVersion ||
        JSON.stringify(menu.conditions) !== JSON.stringify(conditionsSchema.parse(c))
      )
        throw Error('条件或库存已修改，请重新推荐');
      const result = evaluate(
        menu.recipes,
        c,
        await database.inventoryLots.toArray(),
        await epoch(database),
      );
      if (result.errors.length) throw Error(`菜单需要重新校验：${result.errors.join('、')}`);
      const plan: Plan = {
        id: crypto.randomUUID(),
        status: 'planned',
        snapshot: structuredClone(result.menu),
        createdAt: new Date().toISOString(),
      };
      await database.mealPlans.add(plan);
      return plan;
    },
  );
}
export interface Usage {
  ingredientId: string;
  actual: number;
  purchased: number;
  unknown: 'remaining' | 'usedup' | number;
  allocations?: { lotId: string; grams: number }[];
}
export async function completeMeal(
  planId: string,
  usages: Usage[],
  expectedEpoch: number,
  database: FridgeDB = db,
): Promise<Operation> {
  if (isAccountDatabase(database))
    return accountCommand<Operation>('completeMeal', { planId, usages, expectedEpoch });
  return database.transaction(
    'rw',
    [
      database.inventoryLots,
      database.mealPlans,
      database.inventoryOperations,
      database.meta,
      database.settings,
    ],
    async () => {
      const old = await database.inventoryOperations.get(`complete:${planId}`);
      if (old) return old;
      const plan = await database.mealPlans.get(planId);
      if (!plan || plan.status !== 'planned') throw Error('此计划不能再次完成');
      if (expectedEpoch !== (await epoch(database)))
        throw Error('库存已修改，请重新打开完成窗口，核对最新库存');
      const ids = Object.keys(plan.snapshot.requirements);
      if (
        usages.length !== ids.length ||
        new Set(usages.map((u) => u.ingredientId)).size !== ids.length ||
        usages.some((u) => !ids.includes(u.ingredientId))
      )
        throw Error('请核对全部实际食材');
      const changes: Operation['changes'] = [];
      const today = localDate();
      for (const usage of usages) {
        quantity.parse(usage.actual);
        quantity.parse(usage.purchased);
        if (typeof usage.unknown === 'number') quantity.parse(usage.unknown);
        if (usage.purchased > 0) {
          const lot: Lot = {
            id: crypto.randomUUID(),
            ingredientId: usage.ingredientId,
            customName: '',
            quantityGrams: usage.purchased,
            plannedUseDate: null,
            revision: 1,
          };
          await database.inventoryLots.add(lot);
        }
        const lots = (
          await database.inventoryLots.where('ingredientId').equals(usage.ingredientId).toArray()
        )
          .filter((l) => !l.plannedUseDate || l.plannedUseDate >= today)
          .sort(
            (a, b) =>
              (a.plannedUseDate || '9999').localeCompare(b.plannedUseDate || '9999') ||
              a.id.localeCompare(b.id),
          );
        const allocations = usage.allocations || [];
        if (new Set(allocations.map((a) => a.lotId)).size !== allocations.length)
          throw Error('批次分配不能重复');
        for (const allocation of allocations) {
          quantity.parse(allocation.grams);
          const lot = lots.find((l) => l.id === allocation.lotId);
          if (!lot || lot.quantityGrams === null || allocation.grams > lot.quantityGrams)
            throw Error('批次分配超过可用数量或批次不可用');
        }
        if (allocations.reduce((s, a) => s + a.grams, 0) > usage.actual + 1e-8)
          throw Error('手动批次分配超过实际总用量');
        const known = lots
          .filter((l) => l.quantityGrams !== null)
          .sort(
            (a, b) =>
              Number(allocations.some((x) => x.lotId === b.id)) -
              Number(allocations.some((x) => x.lotId === a.id)),
          );
        let remaining = usage.actual;
        for (const lot of known) {
          if (remaining <= 0) break;
          const allocation = allocations.find((a) => a.lotId === lot.id);
          const take = allocation ? allocation.grams : Math.min(lot.quantityGrams!, remaining);
          if (take === 0) continue;
          const updated = {
            ...lot,
            quantityGrams: Math.round((lot.quantityGrams! - take) * 10) / 10,
            revision: lot.revision + 1,
          };
          await database.inventoryLots.put(updated);
          changes.push({
            lotId: lot.id,
            grams: take,
            before: lot,
            afterRevision: updated.revision,
          });
          remaining = Math.round((remaining - take) * 10) / 10;
        }
        if (remaining > 0) {
          const unknown = lots.find((l) => l.quantityGrams === null);
          const settings = await database.settings.get('preferences');
          if (
            !unknown &&
            !settings?.pantry.includes(usage.ingredientId) &&
            !plan.snapshot.conditions.pantry.includes(usage.ingredientId)
          )
            throw Error(
              `${ingredientMap[usage.ingredientId]?.name || usage.ingredientId} 库存不足，请修改用量或录入补买量`,
            );
          const lot = unknown || {
            id: crypto.randomUUID(),
            ingredientId: usage.ingredientId,
            customName: '',
            quantityGrams: null,
            plannedUseDate: null,
            revision: 0,
          };
          if (typeof usage.unknown === 'number' && usage.unknown + 1e-8 < remaining)
            throw Error('补录库存小于实际消耗量');
          const after =
            typeof usage.unknown === 'number'
              ? Math.round((usage.unknown - remaining) * 10) / 10
              : usage.unknown === 'usedup'
                ? 0
                : null;
          await database.inventoryLots.put({
            ...lot,
            quantityGrams: after,
            revision: lot.revision + 1,
          });
          changes.push({
            lotId: lot.id,
            grams: remaining,
            before: lot,
            afterRevision: lot.revision + 1,
            unknownAfter: after,
          });
        }
      }
      const now = new Date().toISOString(),
        operation: Operation = {
          id: `complete:${planId}`,
          planId,
          kind: 'complete',
          changes,
          createdAt: now,
        };
      const actualUsage = usages.map(({ ingredientId, actual, purchased }) => ({
        ingredientId,
        actual,
        purchased,
      }));
      const actualKcal = usages.every(
        (u) => plan.snapshot.ingredientSnapshot[u.ingredientId]?.kcalPer100g != null,
      )
        ? usages.reduce(
            (sum, u) =>
              sum +
              (u.actual * plan.snapshot.ingredientSnapshot[u.ingredientId].kcalPer100g!) / 100,
            0,
          )
        : null;
      await database.inventoryOperations.add(operation);
      await database.mealPlans.put({
        ...plan,
        status: 'completed',
        completedAt: now,
        actualUsage,
        actualKcal,
      });
      await bump(database);
      return operation;
    },
  );
}
export async function undoCompletion(operationId: string, database = db) {
  if (isAccountDatabase(database)) return accountCommand('undoCompletion', { operationId });
  await database.transaction(
    'rw',
    [database.inventoryLots, database.inventoryOperations, database.mealPlans, database.meta],
    async () => {
      const op = await database.inventoryOperations.get(operationId);
      if (!op || op.kind !== 'complete') throw Error('找不到完成记录');
      if (await database.inventoryOperations.get(`undo:${operationId}`)) return;
      let recreated = 0;
      for (const change of op.changes) {
        const now = await database.inventoryLots.get(change.lotId);
        if (change.before.quantityGrams === null) {
          if (now && now.revision !== change.afterRevision)
            throw Error('未知数量的食材后来有修改，请先手动核对库存；本次撤销未执行');
          await database.inventoryLots.put({
            ...change.before,
            revision: (now?.revision || change.afterRevision) + 1,
          });
        } else if (now) {
          if (now.quantityGrams === null) throw Error('库存现已变为未知数量，请先手动核对后撤销');
          await database.inventoryLots.put({
            ...now,
            quantityGrams: Math.round((now.quantityGrams + change.grams) * 10) / 10,
            revision: now.revision + 1,
          });
        } else {
          await database.inventoryLots.add({
            ...change.before,
            quantityGrams: Math.round(change.grams * 10) / 10,
            revision: change.afterRevision + 1,
          });
          recreated++;
        }
      }
      await database.inventoryOperations.add({
        id: `undo:${operationId}`,
        planId: op.planId,
        kind: 'undo',
        changes: [],
        createdAt: new Date().toISOString(),
        reversalOf: operationId,
      });
      await database.mealPlans.update(op.planId, { status: 'cancelled' });
      await bump(database);
      return recreated;
    },
  );
}
export async function favorite(menu: Menu, database = db) {
  if (isAccountDatabase(database)) return accountCommand('favorite', { menu });
  const id = `${menu.id}:${menu.servings}`;
  if (await database.favorites.get(id)) await database.favorites.delete(id);
  else
    await database.favorites.add({
      id,
      recipeIds: menu.recipes.map((r) => r.id),
      servings: menu.servings,
      createdAt: new Date().toISOString(),
    });
}
export async function exportBackup(database = db): Promise<Backup> {
  if (isAccountDatabase(database)) return accountBackup();
  return database.transaction(
    'r',
    [
      database.inventoryLots,
      database.settings,
      database.mealPlans,
      database.favorites,
      database.inventoryOperations,
      database.roughIngredients,
      database.roughMeals,
      database.meta,
    ],
    async () => ({
      applicationId: 'fridge-menu' as const,
      formatVersion: 2 as const,
      catalogVersion,
      exportedAt: new Date().toISOString(),
      inventoryLots: await database.inventoryLots.toArray(),
      settings: (await database.settings.get('preferences')) || defaults,
      mealPlans: await database.mealPlans.toArray(),
      favorites: await database.favorites.toArray(),
      inventoryOperations: await database.inventoryOperations.toArray(),
      roughIngredients: await database.roughIngredients.toArray(),
      roughMeals: await database.roughMeals.toArray(),
      ingredientUsage: await readIngredientUsage(database),
      preferredMode: ((await database.meta.get('uiMode'))?.value === 1 ? 'fine' : 'rough') as
        | 'rough'
        | 'fine',
    }),
  );
}
export type Backup = ReturnType<typeof backupSchema.parse>;
export async function parseBackup(file: {
  size: number;
  text(): Promise<string>;
}): Promise<Backup> {
  if (file.size > 10 * 1024 * 1024) throw Error('备份文件不得超过 10 MB');
  let json: unknown;
  try {
    json = JSON.parse(await file.text());
  } catch {
    throw Error('无法读取 JSON 文件');
  }
  const parsed = backupSchema.safeParse(json);
  if (!parsed.success) throw Error('备份格式、版本或字段无效，原有数据未改变');
  const data = parsed.data;
  const tables = [
    data.inventoryLots,
    data.mealPlans,
    data.favorites,
    data.inventoryOperations,
    data.roughIngredients,
    data.roughMeals,
  ];
  if (tables.reduce((s, t) => s + t.length, 0) > 20000) throw Error('备份记录超过 20000 条');
  for (const rows of tables)
    if (new Set(rows.map((r) => r.id)).size !== rows.length) throw Error('备份包含重复 ID');
  const plans = new Set(data.mealPlans.map((p) => p.id)),
    ops = new Map(data.inventoryOperations.map((o) => [o.id, o]));
  for (const op of data.inventoryOperations) {
    if (
      !plans.has(op.planId) ||
      op.id !== (op.kind === 'complete' ? `complete:${op.planId}` : `undo:complete:${op.planId}`)
    )
      throw Error('库存操作引用或凭证无效');
    if (
      op.kind === 'undo' &&
      (!op.reversalOf ||
        ops.get(op.reversalOf)?.kind !== 'complete' ||
        ops.get(op.reversalOf)?.planId !== op.planId)
    )
      throw Error('撤销引用无效');
    if (
      op.changes.some((c) => c.before.id !== c.lotId || c.afterRevision !== c.before.revision + 1)
    )
      throw Error('库存操作批次引用无效');
  }
  for (const p of data.mealPlans)
    if (p.status === 'completed' && !ops.has(`complete:${p.id}`))
      throw Error('完成记录缺少库存凭证');
  for (const l of data.inventoryLots)
    if (l.ingredientId && !ingredientMap[l.ingredientId]) {
      l.customName = l.customName || `待映射食材 ${l.ingredientId}`;
      l.ingredientId = null;
    }
  return data;
}
export async function replaceBackup(data: Backup, database = db) {
  if (isAccountDatabase(database)) return accountCommand('replaceBackup', { data });
  // Validate again at the mutation boundary, never trust a stale preview object.
  const clean = await parseBackup({
    size: JSON.stringify(data).length * 2,
    text: async () => JSON.stringify(data),
  });
  await database.transaction(
    'rw',
    [
      database.inventoryLots,
      database.settings,
      database.mealPlans,
      database.favorites,
      database.inventoryOperations,
      database.meta,
      database.roughIngredients,
      database.roughMeals,
    ],
    async () => {
      await Promise.all([
        database.inventoryLots.clear(),
        database.settings.clear(),
        database.mealPlans.clear(),
        database.favorites.clear(),
        database.inventoryOperations.clear(),
        database.roughIngredients.clear(),
        database.roughMeals.clear(),
      ]);
      await database.inventoryLots.bulkAdd(clean.inventoryLots);
      await database.settings.add(clean.settings);
      await database.mealPlans.bulkAdd(clean.mealPlans);
      await database.favorites.bulkAdd(clean.favorites);
      await database.inventoryOperations.bulkAdd(clean.inventoryOperations);
      await database.roughIngredients.bulkAdd(clean.roughIngredients);
      await database.roughMeals.bulkAdd(clean.roughMeals);
      // Reset preferences before restoring so removed usage keys cannot linger.
      const usageKeys = (await database.meta.toArray())
        .filter((row) => row.key.startsWith('ingredient-use:'))
        .map((row) => row.key);
      await database.meta.bulkDelete(usageKeys);
      await writeIngredientUsage(clean.ingredientUsage, database);
      await database.meta.put({ key: 'uiMode', value: clean.preferredMode === 'fine' ? 1 : 0 });
      await bump(database);
    },
  );
}
export async function clearData(database = db) {
  if (isAccountDatabase(database)) return accountCommand('clearData');
  await database.transaction('rw', database.tables, async () => {
    const next = (await epoch(database)) + 1;
    for (const t of database.tables) await t.clear();
    await database.meta.put({ key: 'dataEpoch', value: next });
  });
}
export async function loadDemo(database = db) {
  if (isAccountDatabase(database)) return accountCommand('loadDemo');
  const items: [string, number][] = [
    ['egg', 400],
    ['tomato', 600],
    ['cooked-rice', 700],
    ['broccoli', 400],
    ['chicken', 450],
    ['tofu', 500],
    ['noodles', 300],
    ['mushroom', 250],
    ['pepper', 300],
    ['oil', 200],
    ['salt', 100],
    ['soy', 150],
    ['garlic', 80],
  ];
  const d = new Date();
  d.setDate(d.getDate() + 1);
  await database.transaction('rw', database.inventoryLots, database.meta, async () => {
    for (const [id, qty] of items)
      await database.inventoryLots.add({
        id: crypto.randomUUID(),
        ingredientId: id,
        customName: '',
        quantityGrams: qty,
        plannedUseDate: id === 'broccoli' ? localDate(d) : null,
        revision: 1,
      });
    await bump(database);
  });
}
export function currentRecipes(ids: string[]) {
  return ids.map((id) => recipeMap[id]).filter(Boolean);
}
export async function removeFavorite(id: string, database = db) {
  if (isAccountDatabase(database)) return accountCommand('removeFavorite', { id });
  await database.favorites.delete(id);
}
