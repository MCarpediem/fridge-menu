import { db, type FridgeDB } from '../db/database';
import { roughIngredientSchema, roughMenuSchema, sourceRecipeSchema } from '../data/source-schema';
import { ingredientKey } from '../domain/retrieval';
import type { RecipeMode, RoughIngredient, RoughMenu, SourceRecipe } from '../domain/source-types';
import {
  ingredientMap,
  canonicalIngredientId,
  selectableIngredientMap,
  resolveIngredientName,
} from '../data/catalog';
import { localDate, type Lot } from '../domain/types';
import { accountCommand, isAccountDatabase } from './account-api';
import { recordIngredientSelection } from './ingredient-usage';
import { isIngredientName } from '../data/ingredient-names';
export function roughIngredientsFromInventory(lots: Lot[], today = localDate()): RoughIngredient[] {
  return [
    ...new Map(
      lots
        .filter((l) => l.quantityGrams !== 0 && (!l.plannedUseDate || l.plannedUseDate >= today))
        .flatMap((l) => {
          const standard = l.ingredientId ? ingredientMap[l.ingredientId] : null;
          if (standard?.category === '调味品') return [];
          const name = standard?.name || l.customName;
          if (!name) return [];
          const ingredientId = standard ? l.ingredientId : null,
            id = ingredientKey({ name, ingredientId });
          return [[id, { id, name, ingredientId }] as const];
        }),
    ).values(),
  ];
}
export async function useInventoryForRough(database: FridgeDB = db) {
  if (isAccountDatabase(database)) return accountCommand<RoughIngredient[]>('useInventoryForRough');
  return database.transaction(
    'rw',
    [database.inventoryLots, database.roughIngredients, database.meta],
    async () => {
      const list = roughIngredientsFromInventory(await database.inventoryLots.toArray());
      if (!list.length) throw Error('当前没有可带入的食材，请检查数量和计划使用日期');
      await database.roughIngredients.clear();
      await database.roughIngredients.bulkAdd(list);
      await database.meta.put({ key: 'uiMode', value: 0 });
      return list;
    },
  );
}
export async function saveMode(mode: RecipeMode, database = db) {
  if (isAccountDatabase(database)) return accountCommand('saveMode', { mode });
  await database.meta.put({ key: 'uiMode', value: mode === 'fine' ? 1 : 0 });
}
export async function resetRoughIngredients(
  expected: RoughIngredient[],
  database = db,
): Promise<RoughIngredient[]> {
  if (isAccountDatabase(database))
    return accountCommand<RoughIngredient[]>('resetRoughIngredients', { expected });
  return database.transaction('rw', database.roughIngredients, async () => {
    const current = await database.roughIngredients.toArray();
    if (
      current.length !== expected.length ||
      new Set(expected.map((i) => i.id)).size !== expected.length ||
      current.some(
        (i) =>
          !expected.some(
            (e) => e.id === i.id && e.name === i.name && e.ingredientId === i.ingredientId,
          ),
      )
    )
      throw Error('食材清单已变化，请核对后重新重置');
    await database.roughIngredients.clear();
    return current;
  });
}
export async function restoreRoughIngredients(items: RoughIngredient[], database = db) {
  if (isAccountDatabase(database)) return accountCommand('restoreRoughIngredients', { items });
  const clean = roughIngredientSchema.array().min(1).max(20000).parse(items);
  return database.transaction('rw', database.roughIngredients, async () => {
    if (await database.roughIngredients.count()) throw Error('已选择新的食材，无法撤销之前的重置');
    if (new Set(clean.map((i) => i.id)).size !== clean.length) throw Error('清单含重复记录');
    await database.roughIngredients.bulkAdd(clean);
  });
}
export async function toggleRoughIngredient(
  ingredient: Pick<RoughIngredient, 'name' | 'ingredientId'>,
  database = db,
) {
  if (isAccountDatabase(database)) return accountCommand('toggleRoughIngredient', { ingredient });
  const id = ingredientKey(ingredient);
  await database.transaction('rw', database.roughIngredients, database.meta, async () => {
    const equivalent = (await database.roughIngredients.toArray()).filter(
      (i) => ingredientKey(i) === id,
    );
    if (equivalent.length) await database.roughIngredients.bulkDelete(equivalent.map((i) => i.id));
    else {
      if (!isIngredientName(ingredient.name))
        throw Error('请每次选择一种具体食材，不填写组合、品牌调料、厨具或说明文字');
      const choice = ingredient.ingredientId
        ? selectableIngredientMap[canonicalIngredientId(ingredient.ingredientId)]
        : resolveIngredientName(ingredient.name);
      if (ingredient.ingredientId && !choice)
        throw Error('这个旧食材选项未通过审校，请从食材列表重新选择');
      const value = roughIngredientSchema.parse(
        choice ? { name: choice.name, ingredientId: choice.id, id } : { ...ingredient, id },
      );
      await database.roughIngredients.put(value);
      await recordIngredientSelection(value, database);
    }
  });
}
export async function favoriteSourceRecipe(recipe: SourceRecipe, database = db) {
  if (isAccountDatabase(database)) return accountCommand('favoriteSourceRecipe', { recipe });
  const r = sourceRecipeSchema.parse(recipe),
    id = `source:${r.id}`;
  await database.transaction('rw', database.favorites, async () => {
    if (await database.favorites.get(id)) await database.favorites.delete(id);
    else
      await database.favorites.add({
        id,
        recipeIds: [r.id],
        servings: 1,
        createdAt: new Date().toISOString(),
        sourceRecipe: r,
      });
  });
}
export async function planRoughMeal(recipe: SourceRecipe, database = db) {
  if (isAccountDatabase(database)) return accountCommand<string>('planRoughMeal', { recipe });
  const r = sourceRecipeSchema.parse(recipe),
    id = crypto.randomUUID();
  await database.roughMeals.add({
    id,
    recipe: r,
    status: 'planned',
    createdAt: new Date().toISOString(),
  });
  return id;
}
export async function planRoughMenu(menu: RoughMenu, database = db) {
  if (isAccountDatabase(database)) return accountCommand<string>('planRoughMenu', { menu });
  const snapshot = roughMenuSchema.parse(menu),
    id = crypto.randomUUID();
  await database.roughMeals.add({
    id,
    recipe: snapshot.recipes[0],
    menu: snapshot,
    status: 'planned',
    createdAt: new Date().toISOString(),
  });
  return id;
}
export async function favoriteRoughMenu(menu: RoughMenu, database = db) {
  if (isAccountDatabase(database)) return accountCommand('favoriteRoughMenu', { menu });
  const snapshot = roughMenuSchema.parse(menu),
    id = `rough-menu:${snapshot.id}`;
  await database.transaction('rw', database.favorites, async () => {
    if (await database.favorites.get(id)) await database.favorites.delete(id);
    else
      await database.favorites.add({
        id,
        recipeIds: snapshot.recipes.map((r) => r.id),
        servings: snapshot.servings || 1,
        createdAt: new Date().toISOString(),
        sourceMenu: snapshot,
      });
  });
}
export async function completeRoughMeal(id: string, database = db) {
  if (isAccountDatabase(database)) return accountCommand('completeRoughMeal', { id });
  await database.transaction('rw', database.roughMeals, async () => {
    const meal = await database.roughMeals.get(id);
    if (!meal) throw Error('找不到这道菜的计划');
    if (meal.status === 'completed') return;
    await database.roughMeals.update(id, {
      status: 'completed',
      completedAt: new Date().toISOString(),
    });
  });
}
export async function addInventoryNamesToRough(database = db) {
  if (isAccountDatabase(database)) return accountCommand('addInventoryNamesToRough');
  const list = roughIngredientsFromInventory(await database.inventoryLots.toArray());
  await database.roughIngredients.bulkPut(list);
}
