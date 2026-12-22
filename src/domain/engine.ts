import { ingredientMap, recipes as catalog, catalogVersion } from '../data/catalog';
import { conditionsSchema } from '../data/schema';
import { requiredDishCount, sideDishCount } from './meal-size';
import { recipeMeatIds } from './meal-balance';
import {
  localDate,
  type Conditions,
  type Lot,
  type Match,
  type Menu,
  type Recipe,
  type Resource,
  type ScheduledStage,
} from './types';

export function requirements(recipes: Recipe[], servings: number) {
  const result: Record<string, number> = {};
  for (const r of recipes)
    for (const item of r.ingredients)
      if (!item.optional || item.enabled)
        result[item.ingredientId] =
          (result[item.ingredientId] || 0) + (item.gramsAtBaseServings * servings) / r.baseServings;
  return result;
}
export function energy(req: Record<string, number>) {
  let kcal = 0,
    complete = true;
  for (const [id, g] of Object.entries(req)) {
    const n = ingredientMap[id]?.kcalPer100g;
    if (n == null) complete = false;
    else kcal += (g * n) / 100;
  }
  return { kcal, complete };
}
export function matchInventory(
  req: Record<string, number>,
  lots: Lot[],
  pantry: string[],
  today = localDate(),
  availability?: Map<string, { available: number; unknown: boolean }>,
): Match[] {
  return Object.entries(req).map(([ingredientId, required]) => {
    const valid = availability
      ? []
      : lots.filter(
          (l) =>
            l.ingredientId === ingredientId && (!l.plannedUseDate || l.plannedUseDate >= today),
        );
    const available =
      availability?.get(ingredientId)?.available ??
      valid.reduce((s, l) => s + (l.quantityGrams ?? 0), 0);
    const unknown =
      availability?.get(ingredientId)?.unknown ??
      (pantry.includes(ingredientId) || valid.some((l) => l.quantityGrams === null));
    const status =
      available + 1e-8 >= required
        ? 'sufficient'
        : unknown
          ? 'unknown'
          : available > 0
            ? 'insufficient'
            : 'absent';
    return {
      ingredientId,
      required,
      available,
      status,
      missing: status === 'unknown' ? null : Math.max(0, required - available),
    };
  });
}
export function scheduleRecipes(recipes: Recipe[], servings: number): ScheduledStage[] {
  // Launch recipes with passive equipment first so their wait can overlap active work.
  // Equal priorities retain a stable recipe/stage ID order.
  const nodes = recipes
    .flatMap((r) => r.stages.map((s) => ({ r, s, key: `${r.id}:${s.id}` })))
    .sort(
      (a, b) =>
        Number(b.r.requiredEquipment.includes('riceCooker')) -
          Number(a.r.requiredEquipment.includes('riceCooker')) || a.key.localeCompare(b.key),
    );
  const scheduled: ScheduledStage[] = [];
  while (nodes.length) {
    const index = nodes.findIndex((n) =>
      n.s.dependsOn.every((id) => scheduled.some((s) => s.key === `${n.r.id}:${id}`)),
    );
    if (index < 0) throw new Error('菜谱时间阶段存在循环或无效依赖');
    const { r, s, key } = nodes.splice(index, 1)[0];
    const duration =
      (s.minutes + (s.perServingMinutes || 0) * (servings - 1)) *
      Math.ceil(servings / (s.batchSize || 6));
    let start = Math.max(
      0,
      ...s.dependsOn.map((id) => scheduled.find((x) => x.key === `${r.id}:${id}`)!.end),
    );
    for (;;) {
      const conflicts = scheduled.filter(
        (x) =>
          x.start < start + duration &&
          x.end > start &&
          x.resources.some((resource) => s.resources.includes(resource)),
      );
      if (!conflicts.length) break;
      start = Math.min(...conflicts.map((x) => x.end));
    }
    scheduled.push({
      key,
      recipeName: r.name,
      label: s.label,
      start,
      end: start + duration,
      resources: s.resources,
      instructions: r.steps.filter((step) => step.stageId === s.id).map((step) => step.text),
    });
  }
  return scheduled.sort((a, b) => a.start - b.start || a.key.localeCompare(b.key));
}
export function ingredientClosure(id: string, seen = new Set<string>()): Set<string> {
  if (seen.has(id)) return seen;
  seen.add(id);
  for (const child of ingredientMap[id]?.containsIngredientIds || [])
    ingredientClosure(child, seen);
  return seen;
}
export function recipeRestrictions(r: Recipe, c: Conditions): string[] {
  const errors: string[] = [];
  if (c.servings < r.minServings || c.servings > r.maxServings) errors.push('人数不支持');
  if (r.requiredEquipment.some((e) => !c.equipment.includes(e))) errors.push('厨具不满足');
  const ids = new Set(
    r.ingredients
      .filter((i) => !i.optional || i.enabled)
      .flatMap((i) => [...ingredientClosure(i.ingredientId)]),
  );
  if (c.excluded.some((id) => ids.has(id))) errors.push('排除食材');
  if ([...ids].some((id) => ingredientMap[id]?.allergenTags.some((a) => c.allergens.includes(a))))
    errors.push('忌口限制');
  return errors;
}
export function evaluate(
  recipes: Recipe[],
  c: Conditions,
  lots: Lot[],
  epoch: number,
  recent: string[] = [],
  quick = false,
  availability?: Map<string, { available: number; unknown: boolean }>,
  soonIngredients?: Set<string>,
) {
  const req = requirements(recipes, c.servings),
    e = energy(req),
    matches = matchInventory(req, lots, c.pantry, localDate(), availability);
  const schedule = quick ? [] : scheduleRecipes(recipes, c.servings),
    minutes = quick
      ? timeLowerBound(recipes, c.servings)
      : Math.ceil(Math.max(0, ...schedule.map((s) => s.end)));
  const errors = [...new Set(recipes.flatMap((r) => recipeRestrictions(r, c)))];
  const target = requiredDishCount(c);
  if (
    target !== null &&
    (sideDishCount(recipes) !== target || !recipes.some((r) => r.role === 'staple'))
  )
    errors.push('菜品数量');
  const per = e.kcal / c.servings;
  if (c.calories && (!e.complete || per < c.calories[0] - 1e-8 || per > c.calories[1] + 1e-8))
    errors.push(e.complete ? '热量范围' : '营养数据缺失');
  if (c.maxMinutes !== null && minutes > c.maxMinutes) errors.push('整餐时间');
  const missing = matches.filter((m) => m.status === 'absent' || m.status === 'insufficient');
  if ((!c.allowShopping && missing.length) || (c.allowShopping && missing.length > c.maxMissing))
    errors.push('食材不足');
  const nonSeasoning = matches.filter((m) => ingredientMap[m.ingredientId]?.category !== '调味品');
  const weight = nonSeasoning.reduce((s, m) => s + m.required, 0) || 1;
  const coverage = nonSeasoning.reduce((s, m) => s + Math.min(m.required, m.available), 0) / weight;
  const soonDate = new Date();
  soonDate.setDate(soonDate.getDate() + 2);
  const today = localDate(),
    limit = localDate(soonDate);
  const soon = soonIngredients
    ? [...soonIngredients]
    : lots
        .filter(
          (l) =>
            l.ingredientId &&
            l.plannedUseDate &&
            l.plannedUseDate >= today &&
            l.plannedUseDate <= limit,
        )
        .map((l) => l.ingredientId!);
  const usedSoon = nonSeasoning.filter((m) => soon.includes(m.ingredientId));
  const urgency = c.prioritizeSoon ? usedSoon.reduce((s, m) => s + m.required, 0) / weight : 0;
  const center =
    c.calories && e.complete
      ? Math.max(
          0,
          1 -
            Math.abs(per - (c.calories[0] + c.calories[1]) / 2) /
              Math.max(1, (c.calories[1] - c.calories[0]) / 2),
        )
      : 0;
  const novelty = recipes.filter((r) => !recent.includes(r.id)).length / recipes.length;
  const score =
    0.35 * coverage +
    0.25 * urgency +
    0.2 * (1 - Math.min(minutes / 120, 1)) +
    0.1 * center +
    0.1 * novelty;
  const reason =
    c.prioritizeSoon && usedSoon.length
      ? `用到计划近期使用的${ingredientMap[usedSoon[0].ingredientId].name}`
      : missing.length
        ? `补买 ${missing.length} 种食材就能做`
        : `${Math.round(coverage * 100)}% 非调料用量已有库存，约 ${minutes} 分钟完成`;
  const ingredientSnapshot = quick
    ? {}
    : Object.fromEntries(
        Object.keys(req).map((id) => {
          const i = ingredientMap[id];
          return [
            id,
            {
              name: i?.name || id,
              kcalPer100g: i?.kcalPer100g ?? null,
              state: i?.state || 'unknown',
              nutritionSourceId: i?.nutritionSourceId ?? null,
            },
          ];
        }),
      );
  const menu: Menu = {
    id: recipes
      .map((r) => r.id)
      .sort()
      .join('+'),
    recipes,
    servings: c.servings,
    requirements: req,
    ingredientSnapshot,
    kcal: e.kcal,
    nutritionComplete: e.complete,
    minutes,
    schedule,
    matches,
    score,
    reason,
    conditions: quick ? c : conditionsSchema.parse(c),
    epoch,
    catalogVersion,
  };
  return { menu, errors };
}
function* combinations<T>(items: T[], count: number, start = 0, prefix: T[] = []): Generator<T[]> {
  if (count === 0) {
    yield prefix;
    return;
  }
  for (let i = start; i <= items.length - count; i++)
    yield* combinations(items, count - 1, i + 1, [...prefix, items[i]]);
}
const timeBounds = new WeakMap<Recipe, Map<number, Map<Resource, number>>>();
function timeLowerBound(recipes: Recipe[], servings: number) {
  const loads = new Map<Resource, number>();
  for (const recipe of recipes) {
    let byServings = timeBounds.get(recipe);
    if (!byServings) {
      byServings = new Map();
      timeBounds.set(recipe, byServings);
    }
    let byResource = byServings.get(servings);
    if (!byResource) {
      byResource = new Map();
      for (const stage of recipe.stages) {
        const duration =
          (stage.minutes + (stage.perServingMinutes || 0) * (servings - 1)) *
          Math.ceil(servings / (stage.batchSize || 6));
        for (const resource of stage.resources)
          byResource.set(resource, (byResource.get(resource) || 0) + duration);
      }
      byServings.set(servings, byResource);
    }
    for (const [resource, minutes] of byResource)
      loads.set(resource, (loads.get(resource) || 0) + minutes);
  }
  return Math.ceil(Math.max(0, ...loads.values()));
}
export function enumerateRecipes(source: Recipe[], conditions?: Conditions) {
  const complete = source.filter((r) => r.role === 'completeMeal'),
    staples = source.filter((r) => r.role === 'staple'),
    proteins = source.filter((r) => r.role === 'protein'),
    veg = source.filter((r) => r.role === 'vegetable'),
    soup = source.filter((r) => r.role === 'soup');
  return function* () {
    const target = conditions ? requiredDishCount(conditions) : null;
    if (target !== null) {
      // Family meals count dishes separately from rice/noodles. Never satisfy a
      // four-dish request with a complete-meal rice bowl and one vegetable.
      for (const staple of staples)
        for (let soupCount = 0; soupCount <= Math.min(1, target - 1); soupCount++)
          for (
            let proteinCount = 1;
            proteinCount <= Math.min(2, target - soupCount);
            proteinCount++
          ) {
            const vegetableCount = target - proteinCount - soupCount;
            if (vegetableCount < 0) continue;
            for (const p of combinations(proteins, proteinCount))
              for (const v of combinations(veg, vegetableCount))
                for (const s of combinations(soup, soupCount)) yield [staple, ...p, ...v, ...s];
          }
      return;
    }
    for (const r of complete) {
      yield [r];
      for (const v of [...veg, ...soup]) yield [r, v];
    }
    for (const s of staples)
      for (const p of proteins) {
        yield [s, p];
        for (const v of veg) yield [s, p, v];
      }
  };
}
export interface Recommendation {
  menus: Menu[];
  diagnostics: Record<string, number>;
  closest: { menu: Menu; errors: string[] }[];
  total: number;
}
function mainSignature(menu: Menu) {
  return menu.recipes
    .filter((r) => r.role !== 'staple')
    .map((r) => r.id)
    .sort()
    .join('+');
}
export function inventoryGaps(menu: Menu) {
  const missing = menu.matches.filter((m) => m.status === 'absent' || m.status === 'insufficient');
  return {
    main: missing.filter((m) => ingredientMap[m.ingredientId]?.category !== '调味品'),
    seasonings: missing.filter((m) => ingredientMap[m.ingredientId]?.category === '调味品'),
    matchedMain: menu.matches.filter(
      (m) =>
        ingredientMap[m.ingredientId]?.category !== '调味品' &&
        (m.available > 0 || m.status === 'unknown'),
    ),
  };
}
export function recommend(
  c: Conditions,
  lots: Lot[],
  epoch = 0,
  options: {
    source?: Recipe[];
    locked?: string[];
    skip?: string[];
    recent?: string[];
    production?: boolean;
  } = {},
): Recommendation {
  const diagnostics: Record<string, number> = {},
    feasible: Menu[] = [],
    near: { menu: Menu; errors: string[] }[] = [];
  const source = (options.source || catalog).filter(
    (r) => !options.production || r.reviewStatus === 'reviewed',
  );
  const mainSignatures = new WeakMap<Menu, string>();
  const signature = (menu: Menu) => {
    let value = mainSignatures.get(menu);
    if (value === undefined) {
      value = mainSignature(menu);
      mainSignatures.set(menu, value);
    }
    return value;
  };
  // Prefer distinct meats that can actually be used under the current rules.
  // The preference ranks results; it never relaxes inventory/time/allergy checks.
  const usableMeats = new Set<string>();
  let preferredMeatCount = 0;
  const stockRanks = new WeakMap<
    Menu,
    { meatDeficit: number; mainGap: number; seasoningGap: number; meatNames: string[] }
  >();
  function stockRank(menu: Menu) {
    let rank = stockRanks.get(menu);
    if (rank) return rank;
    const matched = new Map(menu.matches.map((m) => [m.ingredientId, m]));
    const meats = new Set<string>();
    let meatDishes = 0;
    for (const recipe of menu.recipes) {
      if (recipe.role === 'soup' || recipe.role === 'staple') continue;
      const ids = recipeMeatIds(recipe);
      if (
        ids.length &&
        ids.every((id) => {
          const match = matched.get(id);
          return (
            usableMeats.has(id) &&
            match &&
            (['sufficient', 'unknown'].includes(match.status) ||
              (match.status === 'insufficient' && match.available >= match.required / c.servings))
          );
        })
      ) {
        meatDishes++;
        ids.forEach((id) => meats.add(id));
      }
    }
    const gaps = inventoryGaps(menu);
    rank = {
      meatDeficit: preferredMeatCount - Math.min(preferredMeatCount, meats.size, meatDishes),
      mainGap: gaps.main.length * 2 - gaps.matchedMain.length * 3,
      seasoningGap: gaps.seasonings.length,
      meatNames: [...meats].map((id) => ingredientMap[id].name),
    };
    stockRanks.set(menu, rank);
    return rank;
  }
  const compareNear = (
    a: { menu: Menu; errors: string[] },
    b: { menu: Menu; errors: string[] },
  ) => {
    const x = stockRank(a.menu),
      y = stockRank(b.menu);
    const otherErrors = (errors: string[]) => errors.filter((e) => e !== '食材不足').length;
    const overtime = (menu: Menu) =>
      c.maxMinutes === null ? 0 : Math.max(0, menu.minutes - c.maxMinutes);
    return (
      otherErrors(a.errors) - otherErrors(b.errors) ||
      x.meatDeficit - y.meatDeficit ||
      // Keep using the stock, but do not pick a multi-hour stew just to use
      // one extra ingredient when a similar stir-fry menu is much quicker.
      x.mainGap + overtime(a.menu) / 20 - (y.mainGap + overtime(b.menu) / 20) ||
      x.mainGap - y.mainGap ||
      (c.maxMinutes !== null
        ? Math.max(0, a.menu.minutes - c.maxMinutes) - Math.max(0, b.menu.minutes - c.maxMinutes)
        : 0) ||
      x.seasoningGap - y.seasoningGap ||
      a.errors.length - b.errors.length ||
      b.menu.score - a.menu.score ||
      a.menu.id.localeCompare(b.menu.id)
    );
  };
  const family = requiredDishCount(c) !== null;
  const availability = new Map<string, { available: number; unknown: boolean }>();
  const soonIngredients = new Set<string>();
  const today = localDate(),
    limitDate = new Date();
  limitDate.setDate(limitDate.getDate() + 2);
  const limit = localDate(limitDate);
  for (const l of lots)
    if (
      l.ingredientId &&
      l.plannedUseDate &&
      l.plannedUseDate >= today &&
      l.plannedUseDate <= limit
    )
      soonIngredients.add(l.ingredientId);
  for (const l of lots) {
    if (!l.ingredientId || (l.plannedUseDate && l.plannedUseDate < localDate())) continue;
    const item = availability.get(l.ingredientId) || { available: 0, unknown: false };
    item.available += l.quantityGrams ?? 0;
    item.unknown ||= l.quantityGrams === null;
    availability.set(l.ingredientId, item);
  }
  for (const id of c.pantry) {
    const item = availability.get(id) || { available: 0, unknown: false };
    item.unknown = true;
    availability.set(id, item);
  }
  for (const recipe of source) {
    if (recipe.role === 'soup' || recipe.role === 'staple' || recipeRestrictions(recipe, c).length)
      continue;
    for (const id of recipeMeatIds(recipe)) {
      const available = availability.get(id);
      const needed = recipe.ingredients
        .filter((i) => i.ingredientId === id && (!i.optional || i.enabled))
        .reduce((sum, i) => sum + (i.gramsAtBaseServings * c.servings) / recipe.baseServings, 0);
      // A meaningful partial amount can guide a gap example, which still lists
      // the shortage. Traces, depleted and expired lots do not count.
      if (available && (available.unknown || available.available + 1e-8 >= needed / c.servings))
        usableMeats.add(id);
    }
  }
  preferredMeatCount = Math.min(usableMeats.size, Math.ceil((requiredDishCount(c) ?? 2) / 2), 2);
  for (const group of enumerateRecipes(source, c)()) {
    if (options.locked?.some((id) => !group.some((r) => r.id === id))) continue;
    let { menu, errors } = evaluate(
      group,
      c,
      lots,
      epoch,
      options.recent,
      family,
      availability,
      soonIngredients,
    );
    if (family && !errors.length)
      ({ menu, errors } = evaluate(
        group,
        c,
        lots,
        epoch,
        options.recent,
        false,
        availability,
        soonIngredients,
      ));
    if (!errors.length) feasible.push(menu);
    else {
      for (const e of new Set(errors)) diagnostics[e] = (diagnostics[e] || 0) + 1;
      if (!errors.includes('排除食材') && !errors.includes('忌口限制')) {
        const entry = { menu, errors };
        // Switching an example should change dishes, not just rice to noodles.
        const duplicate = family
          ? near.findIndex((x) => signature(x.menu) === signature(menu))
          : -1;
        if (duplicate >= 0) {
          if (compareNear(entry, near[duplicate]) < 0) {
            near[duplicate] = entry;
            near.sort(compareNear);
          }
          continue;
        }
        if (!family || near.length < 12 || compareNear(entry, near[near.length - 1]) < 0) {
          near.push(entry);
          if (family) {
            near.sort(compareNear);
            if (near.length > 12) near.pop();
          }
        }
      }
    }
  }
  feasible.sort(
    (a, b) =>
      stockRank(a).meatDeficit - stockRank(b).meatDeficit ||
      b.score - a.score ||
      a.id.localeCompare(b.id),
  );
  // Explain a menu that actually uses the user's food, instead of a fast
  // unrelated recipe that happens to have the same number of failed rules.
  if (family)
    for (let i = 0; i < near.length; i++)
      near[i] = evaluate(
        near[i].menu.recipes,
        c,
        lots,
        epoch,
        options.recent,
        false,
        availability,
        soonIngredients,
      );
  near.sort(compareNear);
  for (const menu of [...feasible, ...near.map((entry) => entry.menu)]) {
    const names = stockRank(menu).meatNames;
    if (names.length) menu.reason = `优先用上已有${names.join('、')}；${menu.reason}`;
  }
  const pool = feasible.filter((m) => !options.skip?.includes(m.id));
  const menus: Menu[] = [];
  for (const m of pool) {
    const mains = m.recipes
      .filter((r) => r.role !== 'staple')
      .map((r) => r.id)
      .sort()
      .join('+');
    if (
      menus.some(
        (x) =>
          x.recipes
            .filter((r) => r.role !== 'staple')
            .map((r) => r.id)
            .sort()
            .join('+') === mains,
      )
    )
      continue;
    menus.push(m);
    if (menus.length === 3) break;
  }
  const seenNear = new Set<string>();
  const distinctNear = near.filter(({ menu }) => {
    const key = signature(menu);
    if (seenNear.has(key)) return false;
    seenNear.add(key);
    return true;
  });
  return { menus, diagnostics, closest: distinctNear.slice(0, 3), total: feasible.length };
}
export function replaceDish(
  menu: Menu,
  recipeId: string,
  c: Conditions,
  lots: Lot[],
  epoch: number,
) {
  const locked = menu.recipes.filter((r) => r.id !== recipeId).map((r) => r.id);
  return recommend(c, lots, epoch, {
    locked,
    source: catalog.filter((r) => r.id !== recipeId),
    skip: [menu.id],
  });
}
export const resourceNames: Record<Resource, string> = {
  cook: '一位操作者',
  burner: '单灶位',
  wok: '炒锅',
  riceCooker: '电饭煲',
  oven: '烤箱',
  pot: '汤锅',
};
