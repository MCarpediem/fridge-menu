import { z } from 'zod';
import { lotSchema, conditionsSchema, menuSchema, quantity, backupSchema } from '../data/schema';
import { roughMenuSchema, sourceRecipeSchema, roughIngredientSchema } from '../data/source-schema';
import type { FridgeDB } from '../db/database';
import * as storage from '../services/storage';
import * as rough from '../services/rough';
import { recipeMap } from '../data/catalog';
const id = z.string().min(1).max(500);
const empty = z.object({});
const schemas = {
  saveLot: z.object({ value: lotSchema }),
  deleteLot: z.object({ id }),
  resetInventory: z.object({
    expected: z.array(z.object({ id, revision: z.number().int().nonnegative() })).max(20000),
  }),
  restoreRemovedInventory: z.object({
    lots: lotSchema.array().min(1).max(20000),
    expectedEpoch: z.number().int().nonnegative(),
  }),
  deleteIngredientLots: z.object({
    ingredientId: id.nullable(),
    customName: z.string().max(80),
    expected: z
      .array(z.object({ id, revision: z.number().int().nonnegative() }))
      .min(1)
      .max(20000),
  }),
  mapCustomIngredient: z.object({
    name: z.string().max(80),
    ingredientId: id,
    expected: z.array(z.object({ id, revision: z.number().int().nonnegative() })).max(20000),
  }),
  saveSettings: z.object({ conditions: conditionsSchema }),
  createPlan: z.object({ menu: menuSchema, conditions: conditionsSchema }),
  completeMeal: z.object({
    planId: id,
    expectedEpoch: z.number().int().nonnegative(),
    usages: z
      .array(
        z.object({
          ingredientId: id,
          actual: quantity,
          purchased: quantity,
          unknown: z.union([z.enum(['remaining', 'usedup']), quantity]),
          allocations: z
            .array(z.object({ lotId: id, grams: quantity }))
            .max(20000)
            .optional(),
        }),
      )
      .max(500),
  }),
  undoCompletion: z.object({ operationId: id }),
  favorite: z.object({ menu: menuSchema }),
  removeFavorite: z.object({ id }),
  replaceBackup: z.object({ data: backupSchema }),
  clearData: empty,
  loadDemo: empty,
  useInventoryForRough: empty,
  addInventoryNamesToRough: empty,
  resetRoughIngredients: z.object({ expected: roughIngredientSchema.array().max(20000) }),
  restoreRoughIngredients: z.object({ items: roughIngredientSchema.array().min(1).max(20000) }),
  saveMode: z.object({ mode: z.enum(['rough', 'fine']) }),
  toggleRoughIngredient: z.object({
    ingredient: z.object({
      name: z.string().trim().min(1).max(80),
      ingredientId: z.string().max(120).nullable(),
    }),
  }),
  favoriteSourceRecipe: z.object({ recipe: sourceRecipeSchema }),
  planRoughMeal: z.object({ recipe: sourceRecipeSchema }),
  planRoughMenu: z.object({ menu: roughMenuSchema }),
  favoriteRoughMenu: z.object({ menu: roughMenuSchema }),
  completeRoughMeal: z.object({ id }),
};
export const commandEnvelopeSchema = z.object({
  command: z.enum(Object.keys(schemas) as [keyof typeof schemas, ...(keyof typeof schemas)[]]),
  args: z.unknown(),
  version: z.number().int().nonnegative(),
  requestId: z.uuid(),
});
export async function executeCommand(
  name: keyof typeof schemas,
  input: unknown,
  db: FridgeDB,
): Promise<unknown> {
  const args = schemas[name].parse(input);
  // The dispatch is explicit: request text is never executed as code or SQL.
  switch (name) {
    case 'saveLot':
      return storage.saveLot((args as z.infer<typeof schemas.saveLot>).value, db);
    case 'deleteLot':
      return storage.deleteLot((args as { id: string }).id, db);
    case 'resetInventory':
      return storage.resetInventory((args as z.infer<typeof schemas.resetInventory>).expected, db);
    case 'restoreRemovedInventory': {
      const a = args as z.infer<typeof schemas.restoreRemovedInventory>;
      return storage.restoreRemovedInventory(a.lots, a.expectedEpoch, db);
    }
    case 'deleteIngredientLots': {
      const a = args as z.infer<typeof schemas.deleteIngredientLots>;
      return storage.deleteIngredientLots(a.ingredientId, a.customName, a.expected, db);
    }
    case 'mapCustomIngredient': {
      const a = args as z.infer<typeof schemas.mapCustomIngredient>;
      return storage.mapCustomIngredient(a.name, a.ingredientId, a.expected, db);
    }
    case 'saveSettings':
      return storage.saveSettings((args as z.infer<typeof schemas.saveSettings>).conditions, db);
    case 'createPlan': {
      const a = args as z.infer<typeof schemas.createPlan>;
      const canonical = a.menu.recipes.map((r) => recipeMap[r.id]);
      if (canonical.some((r) => !r)) throw Error('菜谱版本已变化，请重新推荐');
      return storage.createPlan({ ...a.menu, recipes: canonical }, a.conditions, db);
    }
    case 'completeMeal': {
      const a = args as z.infer<typeof schemas.completeMeal>;
      return storage.completeMeal(a.planId, a.usages, a.expectedEpoch, db);
    }
    case 'undoCompletion':
      return storage.undoCompletion((args as { operationId: string }).operationId, db);
    case 'favorite':
      return storage.favorite((args as z.infer<typeof schemas.favorite>).menu, db);
    case 'removeFavorite':
      return storage.removeFavorite((args as { id: string }).id, db);
    case 'replaceBackup':
      return storage.replaceBackup((args as z.infer<typeof schemas.replaceBackup>).data, db);
    case 'clearData':
      return storage.clearData(db);
    case 'loadDemo':
      return storage.loadDemo(db);
    case 'useInventoryForRough':
      return rough.useInventoryForRough(db);
    case 'addInventoryNamesToRough':
      return rough.addInventoryNamesToRough(db);
    case 'resetRoughIngredients':
      return rough.resetRoughIngredients(
        (args as z.infer<typeof schemas.resetRoughIngredients>).expected,
        db,
      );
    case 'restoreRoughIngredients':
      return rough.restoreRoughIngredients(
        (args as z.infer<typeof schemas.restoreRoughIngredients>).items,
        db,
      );
    case 'saveMode':
      return rough.saveMode((args as z.infer<typeof schemas.saveMode>).mode, db);
    case 'toggleRoughIngredient':
      return rough.toggleRoughIngredient(
        (args as z.infer<typeof schemas.toggleRoughIngredient>).ingredient,
        db,
      );
    case 'favoriteSourceRecipe':
      return rough.favoriteSourceRecipe(
        (args as z.infer<typeof schemas.favoriteSourceRecipe>).recipe,
        db,
      );
    case 'planRoughMeal':
      return rough.planRoughMeal((args as z.infer<typeof schemas.planRoughMeal>).recipe, db);
    case 'planRoughMenu':
      return rough.planRoughMenu((args as z.infer<typeof schemas.planRoughMenu>).menu, db);
    case 'favoriteRoughMenu':
      return rough.favoriteRoughMenu((args as z.infer<typeof schemas.favoriteRoughMenu>).menu, db);
    case 'completeRoughMeal':
      return rough.completeRoughMeal((args as { id: string }).id, db);
  }
}
