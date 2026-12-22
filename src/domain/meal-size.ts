import type { Conditions, Recipe } from './types';
export function suggestedDishCount(servings: number) {
  return servings >= 5 ? 4 : servings >= 3 ? 3 : 2;
}
export function requiredDishCount(conditions: Pick<Conditions, 'servings' | 'dishCount'>) {
  return (
    conditions.dishCount ??
    (conditions.servings >= 3 ? suggestedDishCount(conditions.servings) : null)
  );
}
export function sideDishCount(recipes: Recipe[]) {
  return recipes.filter((r) => r.role !== 'staple' && r.role !== 'completeMeal').length;
}
export function fineMenuSizeText(recipes: Recipe[]) {
  if (recipes.some((r) => r.role === 'completeMeal')) {
    const count = sideDishCount(recipes);
    return count ? `单菜成餐 + ${count} 道配菜` : '单菜成餐';
  }
  const sides = sideDishCount(recipes),
    hasStaple = recipes.some((r) => r.role === 'staple' || r.role === 'completeMeal');
  return `${sides} 道菜${hasStaple ? ' + 主食' : ''}`;
}
