import { describe, it, expect } from 'vitest';
import { defaults, type Recipe, type Conditions, type Lot } from '../../src/domain/types';
import { requiredDishCount, suggestedDishCount, sideDishCount } from '../../src/domain/meal-size';
import { recommend, evaluate, requirements, enumerateRecipes } from '../../src/domain/engine';
import { recipeMap, ingredientMap } from '../../src/data/catalog';
import { menuSchema, backupSchema } from '../../src/data/schema';
import { recommendRoughMenus } from '../../src/domain/rough-menus';
import { sourceRecipeMap } from '../../src/domain/retrieval';
import { emptyCloudBackup } from '../../src/services/cloud-account';
const source = [
  'rice-bowl',
  'tomato-egg',
  'shrimp-egg',
  'home-tofu',
  'garlic-broccoli',
  'stir-cabbage',
  'carrot-zucchini',
  'garlic-lettuce',
  'seaweed-soup',
].map((id) => recipeMap[id]);
const lots: Lot[] = Object.keys(ingredientMap).map((id) => ({
  id,
  ingredientId: id,
  customName: '',
  quantityGrams: 100000,
  plannedUseDate: null,
  revision: 1,
}));
const six: Conditions = { ...defaults, servings: 6, calories: null, maxMinutes: null };
describe('按人数与目标菜数搭配', () => {
  it('默认人数决定菜数，手动值覆盖自动值', () => {
    expect([1, 2, 3, 4, 5, 6].map(suggestedDishCount)).toEqual([2, 2, 3, 3, 4, 4]);
    expect(requiredDishCount(six)).toBe(4);
    expect(requiredDishCount({ ...six, dishCount: 2 })).toBe(2);
    expect(requiredDishCount({ ...defaults })).toBeNull();
  });
  it('六人默认四菜加主食，不会把盖饭和一盘菜算成完整目标', () => {
    const r = recommend(six, lots, 0, { source });
    expect(r.menus.length).toBeGreaterThan(0);
    for (const m of r.menus) {
      expect(sideDishCount(m.recipes)).toBe(4);
      expect(m.recipes.filter((r) => r.role === 'staple')).toHaveLength(1);
      expect(m.recipes).toHaveLength(5);
      expect(evaluate(m.recipes, six, lots, 0).errors).toEqual([]);
      expect(m.schedule).not.toHaveLength(0);
    }
    expect(
      evaluate([recipeMap['beef-rice'], recipeMap['garlic-broccoli']], six, lots, 0).errors,
    ).toContain('菜品数量');
  });
  it('四菜超时明确无合格结果，但缺口仍保持四菜不缩水', () => {
    const r = recommend({ ...six, maxMinutes: 60 }, lots, 0, { source });
    expect(r.menus).toHaveLength(0);
    expect(r.closest.length).toBeGreaterThan(0);
    for (const x of r.closest) {
      expect(x.menu.recipes).toHaveLength(5);
      expect(sideDishCount(x.menu.recipes)).toBe(4);
      expect(x.menu.minutes).toBeGreaterThan(60);
      expect(x.errors).toContain('整餐时间');
    }
  });
  it('手动改为三道或五道时严格满足菜数，不误把主食算入', () => {
    for (const count of [3, 5]) {
      const r = recommend({ ...six, dishCount: count }, lots, 0, { source });
      expect(r.menus.length).toBeGreaterThan(0);
      for (const menu of r.menus) expect(sideDishCount(menu.recipes)).toBe(count);
    }
  });
  it('菜单原始数量按六人计算，并可保存五道以上的菜单快照及收藏', () => {
    const r = recommend(six, lots, 0, { source }),
      menu = r.menus[0];
    expect(menuSchema.safeParse(menu).success).toBe(true);
    expect(menu.requirements).toEqual(requirements(menu.recipes, 6));
    const backup = emptyCloudBackup();
    backup.mealPlans = [
      { id: 'family', status: 'planned', createdAt: new Date().toISOString(), snapshot: menu },
    ];
    backup.favorites = [
      {
        id: 'family-fav',
        recipeIds: menu.recipes.map((r) => r.id),
        servings: 6,
        createdAt: new Date().toISOString(),
      },
    ];
    expect(backupSchema.safeParse(backup).success).toBe(true);
  });
  it('家宴枚举不产生重复菜谱，不能存在两份相同主食', () => {
    for (const group of enumerateRecipes(source, six)()) {
      expect(new Set(group.map((r) => r.id)).size).toBe(group.length);
      expect(group.filter((r) => r.role === 'staple')).toHaveLength(1);
      expect(sideDishCount(group)).toBe(4);
    }
  });
  it('六人粗略模式也产生四菜，分量仅提示核对，旧小家庭逻辑保持兼容', () => {
    const base = sourceRecipeMap['howtocook:西红柿炒鸡蛋'];
    const make = (id: string, ingredientId: string, category = '素菜') => ({
      ...structuredClone(base),
      id,
      name: id,
      category,
      ingredients: [
        {
          ingredientId,
          name: ingredientMap[ingredientId].name,
          original: ingredientMap[ingredientId].name,
          optional: false,
          kind: 'food' as const,
        },
      ],
    });
    const fixtures = [
      make('鸡', 'chicken', '荤菜'),
      make('青菜', 'lettuce'),
      make('土豆', 'potato'),
      make('豆腐', 'tofu'),
      make('米饭', 'cooked-rice', '主食'),
    ];
    const selected = ['chicken', 'lettuce', 'potato', 'tofu', 'cooked-rice'].map((id) => ({
      id,
      name: ingredientMap[id].name,
      ingredientId: id,
    }));
    const r = recommendRoughMenus(selected, { servings: 6, source: fixtures });
    expect(r.menus.length).toBeGreaterThan(0);
    expect(r.menus[0].dishCount).toBe(4);
    expect(r.menus[0].servings).toBe(6);
    expect(r.menus[0].recipes).toHaveLength(5);
    expect(r.menus[0].containsStaple).toBe(true);
    expect(
      recommendRoughMenus(selected.slice(0, 2), { servings: 6, source: fixtures }).menus,
    ).toHaveLength(0);
  });
});
