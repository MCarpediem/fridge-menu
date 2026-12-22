import { ingredientMap } from '../data/catalog';
import { ingredientKey, sourceRecipes } from './retrieval';
import type { RoughIngredient, RoughMenu, SourceIngredient, SourceRecipe } from './source-types';
import { requiredDishCount } from './meal-size';
import { isMeatIngredient } from './meal-balance';

// Aromatics are listed for checking, never counted as large amounts of vegetables.
const aromaticIds = new Set(['garlic', 'ginger', 'scallion', 'cilantro']);
const aromaticNames =
  /^(?:蒜末|蒜泥|姜片|姜丝|葱段|葱姜蒜|葱、姜、蒜|葱、蒜、干辣椒|大葱|小葱花|葱，姜)$/;
const stapleIds = new Set([
  'rice',
  'cooked-rice',
  'noodles',
  'rice-noodles',
  'buckwheat',
  'bread',
  'millet',
  'oats',
  'flour',
  'vermicelli',
]);
const proteinIds = new Set([
  'egg',
  'tofu',
  'soft-tofu',
  'dried-tofu',
  'edamame',
  'soybeans',
  'chicken',
  'thigh',
  'pork',
  'mince',
  'belly',
  'beef',
  'ribs',
  'duck',
  'ham',
  'shrimp',
  'fish',
  'salmon',
  'cod',
  'squid',
  'clams',
  'tuna',
]);
export const isAromatic = (i: SourceIngredient) =>
  aromaticIds.has(i.ingredientId || '') || aromaticNames.test(i.name);
const isTool = (i: SourceIngredient) =>
  i.kind === 'tool' || /^(?:电饭煲|蒸箱|蒸锅|烤盘|铝箔纸|保鲜膜|冰箱|搅拌机\/料理机)$/.test(i.name);
const isFood = (i: SourceIngredient) =>
  (i.kind === 'food' || /牛奶|奶油|酸奶/.test(i.name)) && !isAromatic(i) && !isTool(i);
export function menuFoodIngredients(recipe: SourceRecipe) {
  return recipe.ingredients.filter((i) => !i.optional && isFood(i));
}
function unique<T extends { ingredientId: string | null; name: string }>(items: T[]): T[] {
  return [...new Map(items.map((i) => [ingredientKey(i), i])).values()];
}
interface Candidate {
  recipe: SourceRecipe;
  food: SourceIngredient[];
  keys: Set<string>;
  matched: Set<string>;
  missing: SourceIngredient[];
  staple: boolean;
  protein: boolean;
  vegetable: boolean;
  matchedMeats: Set<string>;
}
function candidate(recipe: SourceRecipe, selected: Set<string>): Candidate {
  const food = unique(menuFoodIngredients(recipe)),
    keys = new Set(food.map(ingredientKey));
  return {
    recipe,
    food,
    keys,
    matched: new Set([...keys].filter((k) => selected.has(k))),
    missing: food.filter((i) => !selected.has(ingredientKey(i))),
    staple: food.some((i) => stapleIds.has(i.ingredientId || '')),
    protein: food.some(
      (i) =>
        proteinIds.has(i.ingredientId || '') ||
        ['肉禽', '水产', '蛋奶豆'].includes(ingredientMap[i.ingredientId || '']?.category),
    ),
    vegetable: food.some((i) => ingredientMap[i.ingredientId || '']?.category === '蔬菜'),
    matchedMeats: new Set(
      food
        .filter((i) => selected.has(ingredientKey(i)) && isMeatIngredient(i.ingredientId))
        .map(ingredientKey),
    ),
  };
}
function meatFit(group: Candidate[], selected: RoughIngredient[], target: number | null) {
  const desired = Math.min(
    new Set(selected.filter((i) => isMeatIngredient(i.ingredientId)).map(ingredientKey)).size,
    Math.ceil((target ?? 2) / 2),
    2,
  );
  const mains = group.filter(
    (c) =>
      c.recipe.category !== '汤羹' && !/汤(?:羹)?$/.test(c.recipe.name) && c.matchedMeats.size > 0,
  );
  return Math.min(desired, mains.length, new Set(mains.flatMap((c) => [...c.matchedMeats])).size);
}
function assess(
  group: Candidate[],
  selected: RoughIngredient[],
  target: number | null = null,
  servings = 1,
): RoughMenu | null {
  const union = unique(group.flatMap((c) => c.food)),
    keys = new Set(union.map(ingredientKey));
  const used = selected.filter((i) => keys.has(ingredientKey(i))),
    unused = selected.filter((i) => !keys.has(ingredientKey(i)));
  const selectedKeys = new Set(selected.map(ingredientKey));
  const missing = union.filter((i) => !selectedKeys.has(ingredientKey(i)));
  if (missing.length > 2 || used.length < 2) return null;
  // A single fixed rice/noodle dish can be a meal. One egg cooked three ways is not.
  if (target === null && group.length === 1 && !(group[0].staple && group[0].protein)) return null;
  const sides = group.filter((c) => !c.staple).length;
  if (target !== null && sides !== target) return null;
  if (
    group.filter((c) => c.recipe.category === '汤羹' || /汤(?:羹)?$/.test(c.recipe.name)).length > 1
  )
    return null;
  if (group.filter((c) => c.staple).length > 1) return null;
  if (
    group.length > 1 &&
    group.some(
      (c, index) =>
        ![...c.matched].some(
          (key) => !group.some((other, j) => j !== index && other.matched.has(key)),
        ),
    )
  )
    return null;
  const protein = group.some((c) => c.protein),
    vegetable = group.some((c) => c.vegetable),
    staple = group.some((c) => c.staple);
  // Need at least a rice/noodle meal or two complementary main ingredients.
  // If no protein is selected, a vegetable combination is still allowed and labelled as such.
  const overlap = group.reduce((n, c) => n + c.matched.size, 0) - used.length;
  const introducesOtherMeat = missing.some((i) => /鸡|鸭|牛|猪|肉|虾|鱼/.test(i.name));
  const score =
    used.length * 100 -
    missing.length * 45 +
    (protein ? 14 : 0) +
    (vegetable ? 12 : 0) +
    (staple ? 8 : 0) +
    meatFit(group, selected, target) * 160 -
    (introducesOtherMeat ? 25 : 0) -
    overlap * 12 -
    group.length * 3;
  const recipes = group
    .map((c) => c.recipe)
    .sort(
      (a, b) =>
        Number(a.category === '汤羹') - Number(b.category === '汤羹') ||
        a.id.localeCompare(b.id, 'zh-CN'),
    );
  return {
    id: recipes
      .map((r) => r.id)
      .sort()
      .join('+'),
    recipes,
    selected,
    used,
    unused,
    missing,
    seasonings: unique(
      recipes.flatMap((r) => r.ingredients.filter((i) => !i.optional && !isTool(i) && !isFood(i))),
    ),
    containsStaple: staple,
    score,
    servings,
    dishCount: target ?? undefined,
  };
}
export interface RoughRecommendation {
  menus: RoughMenu[];
  total: number;
  maxUsed: number;
  hasCandidates: boolean;
}
export function recommendRoughMenus(
  selected: RoughIngredient[],
  options: {
    source?: SourceRecipe[];
    skip?: string[];
    servings?: number;
    dishCount?: number | null;
  } = {},
): RoughRecommendation {
  const uniqueSelected = unique(selected),
    keys = new Set(uniqueSelected.map(ingredientKey));
  if (keys.size < 2) return { menus: [], total: 0, maxUsed: 0, hasCandidates: false };
  const candidates = (options.source || sourceRecipes)
    .map((r) => candidate(r, keys))
    .filter((c) => c.food.length && c.matched.size && c.missing.length <= 2);
  const all: RoughMenu[] = [];
  const servings = options.servings || 1,
    target = requiredDishCount({ servings, dishCount: options.dishCount });
  if (target !== null) {
    // Bounded, deterministic family search avoids freezing on hundreds of source
    // recipes. An empty result is worded as "not found", never proof of no menu.
    const sides = candidates.filter((c) => !c.staple),
      staples = candidates.filter(
        (c) => c.staple && !c.protein && !c.vegetable && c.missing.length === 0,
      );
    let beam: { group: Candidate[]; last: number; rank: number }[] = [
      { group: [], last: -1, rank: 0 },
    ];
    for (let depth = 0; depth < target; depth++) {
      const next: typeof beam = [];
      for (const state of beam)
        for (let i = state.last + 1; i < sides.length; i++) {
          const group = [...state.group, sides[i]],
            food = unique(group.flatMap((c) => c.food)),
            missing = food.filter((f) => !keys.has(ingredientKey(f)));
          if (
            missing.length > 2 ||
            group.filter((c) => c.recipe.category === '汤羹' || /汤(?:羹)?$/.test(c.recipe.name))
              .length > 1
          )
            continue;
          if (
            group.length > 1 &&
            group.some(
              (c, j) =>
                ![...c.matched].some(
                  (k) => !group.some((other, z) => j !== z && other.matched.has(k)),
                ),
            )
          )
            continue;
          const used = new Set(group.flatMap((c) => [...c.matched])).size;
          next.push({
            group,
            last: i,
            rank:
              used * 100 -
              missing.length * 45 -
              (group.reduce((n, c) => n + c.matched.size, 0) - used) * 12 +
              (group.some((c) => c.protein) ? 14 : 0) +
              meatFit(group, uniqueSelected, target) * 160 +
              (group.some((c) => c.vegetable) ? 12 : 0),
          });
        }
      next.sort(
        (a, b) =>
          b.rank - a.rank ||
          a.group
            .map((c) => c.recipe.id)
            .join('+')
            .localeCompare(b.group.map((c) => c.recipe.id).join('+')),
      );
      beam = next.slice(0, 256);
    }
    for (const state of beam) {
      const plain = assess(state.group, uniqueSelected, target, servings);
      if (plain) all.push(plain);
      for (const staple of staples) {
        const full = assess([...state.group, staple], uniqueSelected, target, servings);
        if (full) all.push(full);
      }
    }
  } else {
    // Full deterministic enumeration of the applicable one/two/three dish templates.
    for (let i = 0; i < candidates.length; i++) {
      const a = candidates[i];
      const one = assess([a], uniqueSelected);
      if (one) all.push(one);
      for (let j = i + 1; j < candidates.length; j++) {
        const b = candidates[j];
        if (
          [...a.matched].every((k) => b.matched.has(k)) ||
          [...b.matched].every((k) => a.matched.has(k))
        )
          continue;
        const two = assess([a, b], uniqueSelected);
        if (two) all.push(two);
        for (let k = j + 1; k < candidates.length; k++) {
          const three = assess([a, b, candidates[k]], uniqueSelected);
          if (three) all.push(three);
        }
      }
    }
  }
  all.sort(
    (a, b) =>
      Number(a.missing.length > 0) - Number(b.missing.length > 0) ||
      b.score - a.score ||
      a.id.localeCompare(b.id, 'zh-CN'),
  );
  const menus: RoughMenu[] = [],
    signatures = new Set<string>();
  const pool = all.filter((m) => !options.skip?.includes(m.id));
  while (pool.length && menus.length < 3) {
    let bestIndex = 0,
      bestValue = -Infinity;
    for (let index = 0; index < pool.length; index++) {
      const m = pool[index];
      const repeat = Math.max(
        0,
        ...menus.map((other) => {
          const sameUsed =
            m.used.map(ingredientKey).sort().join('|') ===
            other.used.map(ingredientKey).sort().join('|');
          const common = m.recipes.filter((r) => other.recipes.some((o) => o.id === r.id)).length;
          return (sameUsed ? 35 : 0) + common * 5;
        }),
      );
      const value = m.score - repeat - (m.missing.length ? 10000 : 0);
      if (value > bestValue) {
        bestValue = value;
        bestIndex = index;
      }
    }
    const m = pool.splice(bestIndex, 1)[0];
    // A different egg technique does not count as a fresh whole-meal suggestion.
    const signature = m.recipes
      .map((r) => menuFoodIngredients(r).map(ingredientKey).sort().join('|'))
      .sort()
      .join('+');
    if (signatures.has(signature)) continue;
    if (
      menus.some(
        (other) =>
          m.recipes.filter((r) => other.recipes.some((o) => o.id === r.id)).length ===
          Math.min(m.recipes.length, other.recipes.length),
      )
    )
      continue;
    signatures.add(signature);
    menus.push(m);
  }
  return {
    menus,
    total: all.length,
    maxUsed: Math.max(0, ...menus.map((m) => m.used.length)),
    hasCandidates: candidates.length > 0,
  };
}
