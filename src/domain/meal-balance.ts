import { ingredientMap } from '../data/catalog';
import type { Recipe } from './types';

// Eggs and tofu are protein foods, but should not stand in for the user's meat.
export const isMeatIngredient = (id: string | null | undefined) =>
  ['肉禽', '水产'].includes(ingredientMap[id || '']?.category);

const meatCache = new WeakMap<Recipe, string[]>();
export function recipeMeatIds(recipe: Recipe): string[] {
  let ids = meatCache.get(recipe);
  if (!ids) {
    ids = recipe.ingredients
      .filter((i) => (!i.optional || i.enabled) && isMeatIngredient(i.ingredientId))
      .map((i) => i.ingredientId);
    meatCache.set(recipe, ids);
  }
  return ids;
}

export function mealBalanceText(recipes: Recipe[]): string {
  const counts = { meat: 0, eggBean: 0, vegetable: 0, soup: 0 };
  for (const r of recipes) {
    if (r.role === 'staple' || r.role === 'completeMeal') continue;
    if (r.role === 'soup') counts.soup++;
    else if (recipeMeatIds(r).length) counts.meat++;
    else if (r.role === 'protein') counts.eggBean++;
    else counts.vegetable++;
  }
  return [
    counts.meat && `${counts.meat} 道荤菜`,
    counts.eggBean && `${counts.eggBean} 道蛋豆菜`,
    counts.vegetable && `${counts.vegetable} 道素菜`,
    counts.soup && `${counts.soup} 道汤`,
  ]
    .filter(Boolean)
    .join(' · ');
}
