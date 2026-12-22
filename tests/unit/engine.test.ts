import { describe, it, expect } from 'vitest';
import { ingredientMap, recipeMap } from '../../src/data/catalog';
import {
  energy,
  evaluate,
  matchInventory,
  recommend,
  replaceDish,
  requirements,
  scheduleRecipes,
} from '../../src/domain/engine';
import { defaults, type Conditions, type Lot, type Recipe } from '../../src/domain/types';
import { conditionsSchema, lotSchema } from '../../src/data/schema';
const c: Conditions = {
  ...defaults,
  calories: null,
  maxMinutes: null,
  allowShopping: true,
  maxMissing: 3,
};
const lot = (id: string, qty: number | null, date: string | null = null): Lot => ({
  id: crypto.randomUUID(),
  ingredientId: id,
  quantityGrams: qty,
  plannedUseDate: date,
  customName: '',
  revision: 1,
});
const allLots = Object.keys(ingredientMap).map((id) => lot(id, 10000));
describe('计算与匹配', () => {
  it('人数缩放包含熟米饭与油，每人能量一致', () => {
    const r = recipeMap['tomato-egg-rice'];
    const one = requirements([r], 1),
      two = requirements([r], 2);
    expect(two.egg).toBe(one.egg * 2);
    expect(one['cooked-rice']).toBe(220);
    expect(one.oil).toBe(8);
    expect(energy(two).kcal / 2).toBeCloseTo(energy(one).kcal);
  });
  it('合并多道菜的同一种食材，不重复消费库存', () => {
    const req = requirements([recipeMap['tomato-egg'], recipeMap['leek-egg']], 1);
    expect(req.egg).toBe(200);
    const m = matchInventory(req, [lot('egg', 150)], []).find((x) => x.ingredientId === 'egg')!;
    expect(m.status).toBe('insufficient');
    expect(m.missing).toBe(50);
  });
  it('区分未知、零、缺失和足够', () => {
    expect(matchInventory({ egg: 100 }, [lot('egg', null)], [])[0].status).toBe('unknown');
    expect(matchInventory({ egg: 100 }, [lot('egg', 0)], [])[0].status).toBe('absent');
    expect(matchInventory({ egg: 100 }, [], ['egg'])[0].status).toBe('unknown');
    expect(matchInventory({ egg: 100 }, [lot('egg', 100), lot('egg', null)], [])[0].status).toBe(
      'sufficient',
    );
  });
  it('过日期批次不参与，今日批次参与', () => {
    const m = matchInventory(
      { egg: 120 },
      [lot('egg', 100, '2026-01-01'), lot('egg', 50, '2026-01-02')],
      [],
      '2026-01-02',
    )[0];
    expect(m.available).toBe(50);
  });
  it('生米不能替代熟米饭', () =>
    expect(matchInventory({ 'cooked-rice': 100 }, [lot('rice', 500)], [])[0].status).toBe(
      'absent',
    ));
  it('缺少营养数据不能当作零', () => {
    expect(energy({ nonexistent: 5, egg: 100 }).complete).toBe(false);
    const r = structuredClone(recipeMap['tomato-egg-rice']);
    r.ingredients.push({
      ingredientId: 'nonexistent',
      gramsAtBaseServings: 1,
      optional: false,
      enabled: true,
    });
    expect(evaluate([r], { ...c, calories: [1, 10000] }, allLots, 0).errors).toContain(
      '营养数据缺失',
    );
  });
  it('热量筛选使用原始值，上下界均包含', () => {
    const r = recipeMap['tomato-egg-rice'];
    const exact = energy(requirements([r], 1)).kcal;
    expect(evaluate([r], { ...c, calories: [exact, exact] }, allLots, 0).errors).not.toContain(
      '热量范围',
    );
    expect(evaluate([r], { ...c, calories: [exact + 0.01, 1000] }, allLots, 0).errors).toContain(
      '热量范围',
    );
    expect(evaluate([r], { ...c, calories: [1, exact - 0.01] }, allLots, 0).errors).toContain(
      '热量范围',
    );
  });
  it('复合调料包含被排除食材也会排除', () => {
    const r = recipeMap['chicken-rice'];
    expect(evaluate([r], { ...c, excluded: ['soybeans'] }, allLots, 0).errors).toContain(
      '排除食材',
    );
    expect(evaluate([r], { ...c, allergens: ['小麦'] }, allLots, 0).errors).toContain('忌口限制');
  });
  it('可选配料关闭时不参与用量', () => {
    const r = structuredClone(recipeMap['rice-bowl']);
    r.ingredients.push({
      ingredientId: 'egg',
      gramsAtBaseServings: 100,
      optional: true,
      enabled: false,
    });
    expect(requirements([r], 1).egg).toBeUndefined();
    r.ingredients[1].enabled = true;
    expect(requirements([r], 1).egg).toBe(100);
  });
  it('拒绝负数、无穷、NaN 与错误日期', () => {
    for (const q of [-1, Infinity, NaN, 1.123])
      expect(lotSchema.safeParse(lot('egg', q)).success).toBe(false);
    expect(lotSchema.safeParse(lot('egg', 1, '2026-02-30')).success).toBe(false);
    expect(conditionsSchema.safeParse({ ...c, calories: [600, 400] }).success).toBe(false);
  });
});
describe('整餐调度与推荐', () => {
  it('一个操作者和锅的阶段不重叠，顺序依赖满足', () => {
    const rs = [recipeMap['rice-bowl'], recipeMap['tomato-egg'], recipeMap['garlic-broccoli']];
    const schedule = scheduleRecipes(rs, 2);
    for (const a of schedule)
      for (const b of schedule)
        if (a.key !== b.key && a.resources.some((r) => b.resources.includes(r)))
          expect(a.end <= b.start || b.end <= a.start).toBe(true);
    for (const r of rs)
      for (const stage of r.stages)
        for (const dep of stage.dependsOn)
          expect(
            schedule.find((s) => s.key === `${r.id}:${stage.id}`)!.start,
          ).toBeGreaterThanOrEqual(schedule.find((s) => s.key === `${r.id}:${dep}`)!.end);
  });
  it('电饭煲被动工作时可以做另一道菜', () => {
    const r = recipeMap['steamed-rice'],
      v = recipeMap['garlic-broccoli'];
    const combined = scheduleRecipes([r, v], 1);
    const total = Math.max(...combined.map((s) => s.end));
    expect(total).toBeLessThan(
      Math.max(...scheduleRecipes([r], 1).map((s) => s.end)) +
        Math.max(...scheduleRecipes([v], 1).map((s) => s.end)),
    );
  });
  it('大份量分批增加实际时间，不低报', () => {
    const r = recipeMap['tomato-egg'];
    const end = (n: number) => Math.max(...scheduleRecipes([r], n).map((s) => s.end));
    expect(end(6)).toBeGreaterThan(end(2));
  });
  it('阶段依赖环会失败', () => {
    const r = structuredClone(recipeMap['rice-bowl']);
    r.stages[0].dependsOn = ['finish'];
    expect(() => scheduleRecipes([r], 1)).toThrow();
  });
  it('缺料按标准 ID 去重且严格遵守补买上限', () => {
    const result = recommend({ ...c, maxMissing: 1 }, [], 0, {
      source: [recipeMap['rice-bowl'], recipeMap['tomato-egg']],
    });
    expect(result.menus).toHaveLength(0);
    const r = recommend(
      { ...c, maxMissing: 3 },
      allLots.filter((l) => l.ingredientId !== 'egg'),
      0,
    );
    for (const m of r.menus)
      expect(m.matches.filter((x) => x.missing).length).toBeLessThanOrEqual(3);
  });
  it('现有模式可以保留未知量，但不是足够', () => {
    const source = [recipeMap['tomato-egg-rice']];
    const lots = source[0].ingredients.map((i) => lot(i.ingredientId, null));
    const result = recommend({ ...defaults }, lots, 0, { source });
    expect(result.menus).toHaveLength(1);
    expect(result.menus[0].matches.every((m) => m.status === 'unknown')).toBe(true);
  });
  it('设备和时限是硬约束，不默默放宽', () => {
    expect(recommend({ ...c, equipment: [], maxMinutes: 1 }, allLots, 0).menus).toHaveLength(0);
    expect(
      recommend({ ...c, equipment: [], maxMinutes: 1 }, allLots, 0).diagnostics['厨具不满足'],
    ).toBeGreaterThan(0);
  });
  it('换菜锁定其他菜并重新计算整餐', () => {
    const menu = evaluate([recipeMap['rice-bowl'], recipeMap['tomato-egg']], c, allLots, 4).menu;
    const result = replaceDish(menu, 'tomato-egg', c, allLots, 4);
    expect(result.menus.length).toBeGreaterThan(0);
    for (const m of result.menus) {
      expect(m.recipes.some((r) => r.id === 'rice-bowl')).toBe(true);
      expect(m.recipes.some((r) => r.id === 'tomato-egg')).toBe(false);
      expect(evaluate(m.recipes, c, allLots, 4).errors).toEqual([]);
    }
  });
  it('正式模式排除所有待审核配方', () =>
    expect(recommend(c, allLots, 0, { production: true }).menus).toHaveLength(0));
  it('推荐稳定且最多三套', () => {
    const a = recommend(c, allLots, 1),
      b = recommend(c, allLots, 1);
    expect(a.menus.map((m) => m.id)).toEqual(b.menus.map((m) => m.id));
    expect(a.menus.length).toBeLessThanOrEqual(3);
  });
});
