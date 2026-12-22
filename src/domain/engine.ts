import { ingredientMap, recipes as catalog, catalogVersion } from '../data/catalog';
import { conditionsSchema } from '../data/schema';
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
): Match[] {
  return Object.entries(req).map(([ingredientId, required]) => {
    const valid = lots.filter(
      (l) => l.ingredientId === ingredientId && (!l.plannedUseDate || l.plannedUseDate >= today),
    );
    const available = valid.reduce((s, l) => s + (l.quantityGrams ?? 0), 0);
    const unknown = pantry.includes(ingredientId) || valid.some((l) => l.quantityGrams === null);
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
) {
  const req = requirements(recipes, c.servings),
    e = energy(req),
    matches = matchInventory(req, lots, c.pantry);
  const schedule = scheduleRecipes(recipes, c.servings),
    minutes = Math.ceil(Math.max(0, ...schedule.map((s) => s.end)));
  const errors = [...new Set(recipes.flatMap((r) => recipeRestrictions(r, c)))];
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
  const soon = lots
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
  const ingredientSnapshot = Object.fromEntries(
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
    conditions: conditionsSchema.parse(c),
    epoch,
    catalogVersion,
  };
  return { menu, errors };
}
export function enumerateRecipes(source: Recipe[]) {
  const complete = source.filter((r) => r.role === 'completeMeal'),
    staples = source.filter((r) => r.role === 'staple'),
    proteins = source.filter((r) => r.role === 'protein'),
    veg = source.filter((r) => r.role === 'vegetable'),
    soup = source.filter((r) => r.role === 'soup');
  return function* () {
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
  for (const group of enumerateRecipes(source)()) {
    if (options.locked?.some((id) => !group.some((r) => r.id === id))) continue;
    const { menu, errors } = evaluate(group, c, lots, epoch, options.recent);
    if (!errors.length) feasible.push(menu);
    else {
      for (const e of new Set(errors)) diagnostics[e] = (diagnostics[e] || 0) + 1;
      if (!errors.includes('排除食材') && !errors.includes('忌口限制')) near.push({ menu, errors });
    }
  }
  feasible.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
  // Explain a menu that actually uses the user's food, instead of a fast
  // unrelated recipe that happens to have the same number of failed rules.
  const otherErrors = (errors: string[]) => errors.filter((e) => e !== '食材不足').length;
  near.sort((a, b) => {
    const x = inventoryGaps(a.menu),
      y = inventoryGaps(b.menu);
    return (
      otherErrors(a.errors) - otherErrors(b.errors) ||
      x.main.length * 2 -
        x.matchedMain.length * 3 -
        (y.main.length * 2 - y.matchedMain.length * 3) ||
      x.seasonings.length - y.seasonings.length ||
      a.errors.length - b.errors.length ||
      b.menu.score - a.menu.score ||
      a.menu.id.localeCompare(b.menu.id)
    );
  });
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
  return { menus, diagnostics, closest: near.slice(0, 3), total: feasible.length };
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
