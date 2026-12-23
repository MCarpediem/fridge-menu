import { db, type FridgeDB } from '../db/database';
import { ingredientKey } from '../domain/retrieval';

const prefix = 'ingredient-use:';
export async function recordIngredientSelection(
  ingredient: { name: string; ingredientId: string | null },
  database: FridgeDB,
) {
  const key = prefix + ingredientKey(ingredient);
  const count = (await database.meta.get(key))?.value || 0;
  await database.meta.put({ key, value: Math.min(count + 1, 1000000) });
}
export async function readIngredientUsage(database = db): Promise<Record<string, number>> {
  return Object.fromEntries(
    (await database.meta.toArray())
      .filter((row) => row.key.startsWith(prefix))
      .map((row) => [row.key.slice(prefix.length), row.value]),
  );
}
export async function writeIngredientUsage(usage: Record<string, number>, database: FridgeDB) {
  await database.meta.bulkPut(
    Object.entries(usage).map(([key, value]) => ({ key: prefix + key, value })),
  );
}
