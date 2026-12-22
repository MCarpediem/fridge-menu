import imported from '../data/source-recipes.json';
import { sourceRecipeSchema } from '../data/source-schema';
import { ingredientMap, resolveIngredientName } from '../data/catalog';
import type { RoughIngredient, SourceIngredient, SourceRecipe } from './source-types';
export const sourceRecipes: SourceRecipe[] = sourceRecipeSchema
  .array()
  .parse(imported)
  .map((recipe) => ({
    ...recipe,
    ingredients: recipe.ingredients.map((i) => ({
      ...i,
      ingredientId: i.ingredientId ?? resolveIngredientName(i.name)?.id ?? null,
    })),
  }));
export const sourceRecipeMap = Object.fromEntries(sourceRecipes.map((r) => [r.id, r]));
export const sourceFoodIngredients = [
  ...new Map(
    sourceRecipes.flatMap((r) =>
      r.ingredients
        .filter((i) => i.kind === 'food')
        .map(
          (i) =>
            [
              ingredientKey(i),
              {
                name: i.ingredientId ? ingredientMap[i.ingredientId]?.name || i.name : i.name,
                ingredientId: i.ingredientId,
              },
            ] as const,
        ),
    ),
  ).values(),
];
export function ingredientKey(i: Pick<SourceIngredient, 'ingredientId' | 'name'>) {
  return i.ingredientId || `name:${i.name.replace(/\s/g, '').toLowerCase()}`;
}
export interface RecipeHit {
  recipe: SourceRecipe;
  matched: SourceIngredient[];
  missing: SourceIngredient[];
  seasonings: SourceIngredient[];
  score: number;
}
export function retrieveRecipes(input: {
  ingredients: RoughIngredient[];
  query?: string;
  category?: string;
  onlyAvailable?: boolean;
  excluded?: string[];
  allergens?: string[];
  source?: SourceRecipe[];
}): RecipeHit[] {
  const selected = new Set(input.ingredients.map(ingredientKey));
  const tokens = (input.query || '')
    .trim()
    .toLowerCase()
    .split(/[\s，、,]+/)
    .filter(Boolean);
  return (input.source || sourceRecipes)
    .flatMap((recipe) => {
      if (input.category && input.category !== '全部' && recipe.category !== input.category)
        return [];
      const active = recipe.ingredients.filter((i) => !i.optional && i.kind !== 'tool');
      if (input.excluded?.some((id) => active.some((i) => i.ingredientId === id))) return [];
      // Unknown source composition must not be labelled safe for a configured allergy.
      if (
        input.allergens?.length &&
        active.some(
          (i) =>
            !i.ingredientId ||
            ingredientMap[i.ingredientId]?.allergenTags.some((tag) =>
              input.allergens!.includes(tag),
            ),
        )
      )
        return [];
      const searchText = [
        recipe.name,
        recipe.category,
        ...recipe.ingredients.flatMap((i) => [
          i.name,
          ...(ingredientMap[i.ingredientId || '']?.aliases || []),
          ingredientMap[i.ingredientId || '']?.name || '',
        ]),
        ...recipe.searchTags,
      ]
        .join(' ')
        .toLowerCase();
      if (tokens.some((t) => !searchText.includes(t))) return [];
      const main = active.filter((i) => i.kind === 'food'),
        matched = main.filter((i) => selected.has(ingredientKey(i))),
        missing = main.filter((i) => !selected.has(ingredientKey(i)));
      if (input.onlyAvailable && missing.length) return [];
      const score =
        (main.length ? matched.length / main.length : 0) * 100 +
        matched.length * 0.1 +
        (tokens.length && tokens.every((t) => recipe.name.toLowerCase().includes(t)) ? 20 : 0);
      return [
        {
          recipe,
          matched,
          missing,
          seasonings: active.filter((i) => i.kind === 'seasoning'),
          score,
        },
      ];
    })
    .sort(
      (a, b) =>
        b.score - a.score ||
        a.missing.length - b.missing.length ||
        a.recipe.id.localeCompare(b.recipe.id, 'zh-CN'),
    );
}
