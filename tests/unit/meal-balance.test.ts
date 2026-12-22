import { describe, expect, it } from 'vitest';
import { ingredientMap, recipeMap } from '../../src/data/catalog';
import { evaluate, recommend } from '../../src/domain/engine';
import { mealBalanceText, recipeMeatIds } from '../../src/domain/meal-balance';
import { defaults, type Lot } from '../../src/domain/types';
import { recommendRoughMenus } from '../../src/domain/rough-menus';
import { sourceRecipeMap } from '../../src/domain/retrieval';

const lot = (id: string, quantityGrams: number | null = 10000): Lot => ({
  id,
  ingredientId: id,
  customName: '',
  quantityGrams,
  plannedUseDate: null,
  revision: 1,
});
const c = { ...defaults, servings: 6, calories: null, maxMinutes: 60 };
const stock = [
  'napa',
  'broccoli',
  'shrimp',
  'beef',
  'potato',
  'carrot',
  'source:鸡腿',
  'onion',
  'egg',
  'garlic',
  'lettuce',
];
const meats = (recipes: (typeof recipeMap)[string][]) =>
  recipes.filter((r) => r.role !== 'soup' && recipeMeatIds(r).length);
const source = [
  'rice-bowl',
  'onion-beef',
  'broccoli-chicken',
  'shrimp-egg',
  'leek-egg',
  'garlic-broccoli',
  'garlic-lettuce',
  'vinegar-potato',
  'seaweed-soup',
].map((id) => recipeMap[id]);

describe('现有肉类与荤素搭配', () => {
  it('六人截图库存的缺口示例使用两种已有肉类，保持四菜和真实缺料、时间', () => {
    expect(stock.every((id) => ingredientMap[id])).toBe(true);
    const lots = stock.map((id) => lot(id, null));
    const result = recommend(c, lots);
    expect(result.closest.length).toBeGreaterThan(0);
    const stirFry = [
      'rice-bowl',
      'onion-beef',
      'shrimp-egg',
      'garlic-broccoli',
      'garlic-lettuce',
    ].map((id) => recipeMap[id]);
    expect(result.closest[0].menu.minutes).toBeLessThanOrEqual(
      evaluate(stirFry, c, lots, 0).menu.minutes,
    );
    for (const { menu, errors } of result.closest) {
      expect(meats(menu.recipes)).toHaveLength(2);
      expect(new Set(meats(menu.recipes).flatMap(recipeMeatIds)).size).toBeGreaterThanOrEqual(2);
      expect(menu.recipes).toHaveLength(5);
      expect(menu.recipes.some((r) => r.role === 'vegetable')).toBe(true);
      expect(errors).toEqual(evaluate(menu.recipes, c, lots, 0).errors);
      expect(menu.minutes).toBe(evaluate(menu.recipes, c, lots, 0).menu.minutes);
      expect(
        menu.matches.some(
          (m) => ingredientMap[m.ingredientId]?.category === '主食' && m.status === 'absent',
        ),
      ).toBe(true);
    }
  }, 30000);

  it('有效菜单也优先现有肉和水产，不用蛋豆菜代替荤菜', () => {
    const lots = Object.keys(ingredientMap).map((id) => lot(id));
    const conditions = { ...c, maxMinutes: null };
    const result = recommend(conditions, lots, 0, { source });
    expect(result.menus.length).toBeGreaterThan(0);
    for (const menu of result.menus) {
      expect(meats(menu.recipes)).toHaveLength(2);
      expect(evaluate(menu.recipes, conditions, lots, 0).errors).toEqual([]);
      expect(mealBalanceText(menu.recipes)).toContain('2 道荤菜');
    }
    expect(recipeMeatIds(recipeMap['leek-egg'])).toEqual([]);
    expect(recipeMeatIds(recipeMap['home-tofu'])).toEqual([]);
  });

  it('六人份肉量不足仍可展示用现有肉的缺口方案，明确剩余缺量', () => {
    const lots = stock.map((id) => lot(id, 500));
    const result = recommend(c, lots, 0, { source });
    const { menu, errors } = result.closest[0];
    expect(meats(menu.recipes)).toHaveLength(2);
    expect(errors).toContain('食材不足');
    expect(
      menu.matches.some(
        (m) =>
          ['beef', 'chicken', 'shrimp'].includes(m.ingredientId) &&
          m.status === 'insufficient' &&
          m.missing! > 0,
      ),
    ).toBe(true);
  });

  it('用完、过期和不足量的肉不被当作可用荤菜，忌口继续排除', () => {
    const vegLots = Object.keys(ingredientMap)
      .filter((id) => !['肉禽', '水产'].includes(ingredientMap[id].category))
      .map((id) => lot(id));
    const blocked = [
      lot('beef', 0),
      { ...lot('chicken'), plannedUseDate: '2000-01-01' },
      lot('shrimp', 1),
    ];
    const conditions = { ...c, maxMinutes: null, excluded: ['shrimp'] };
    const result = recommend(conditions, [...vegLots, ...blocked], 0, { source });
    expect(result.menus.length).toBeGreaterThan(0);
    for (const menu of result.menus) expect(meats(menu.recipes)).toHaveLength(0);
    expect(result.closest.every(({ menu }) => !menu.requirements.shrimp)).toBe(true);
  });

  it('粗略六人餐兼顾已选肉类、水产与蔬菜，不被更多素菜挤掉', () => {
    const base = sourceRecipeMap['howtocook:西红柿炒鸡蛋'];
    const ids = ['beef', 'shrimp', 'broccoli', 'potato', 'carrot', 'lettuce', 'onion', 'egg'];
    const selected = ids.map((id) => ({ id, ingredientId: id, name: ingredientMap[id].name }));
    const fixtures = ids.map((id) => ({
      ...base,
      id,
      name: id,
      category: '家常菜',
      ingredients: [
        {
          ingredientId: id,
          name: ingredientMap[id].name,
          original: '',
          optional: false,
          kind: 'food' as const,
        },
      ],
    }));
    const result = recommendRoughMenus(selected, { servings: 6, source: fixtures });
    expect(result.menus.length).toBeGreaterThan(0);
    for (const menu of result.menus) {
      expect(menu.used.filter((i) => ['beef', 'shrimp'].includes(i.ingredientId!))).toHaveLength(2);
      expect(menu.recipes).toHaveLength(4);
      expect(menu.missing).toHaveLength(0);
    }
  });
});
