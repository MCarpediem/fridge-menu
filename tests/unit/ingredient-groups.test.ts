import { describe, expect, it } from 'vitest';
import { ingredients, ingredientMap, selectableIngredients } from '../../src/data/catalog';
import { ingredientGroup, rankedIngredientGroups } from '../../src/domain/ingredient-groups';
import { isIngredientName } from '../../src/data/ingredient-names';
import { searchIngredients } from '../../src/data/catalog';

describe('食材分类与个人常用排序', () => {
  it('可见食材只属于一个大类，隐藏调味配料与非食物，海鲜菇不归水产', () => {
    const groups = rankedIngredientGroups({});
    const ids = groups.flatMap((g) => g.items.map((i) => i.id));
    const visible = selectableIngredients.filter(
      (i) => isIngredientName(i.name) && ingredientGroup(i) !== 'seasoning',
    );
    expect(ids).toHaveLength(visible.length);
    expect(new Set(ids).size).toBe(visible.length);
    expect(groups.some((g) => g.id === 'seasoning')).toBe(false);
    expect(ingredientGroup(ingredientMap['seafood-mushroom'])).toBe('mushroom');
    expect(ingredientGroup(ingredientMap.egg)).toBe('eggBean');
    expect(ingredientGroup(ingredientMap.garlic)).toBe('seasoning');
  });
  it('厨具耗材和标题不出现，保留真实食物及已有库存 ID', () => {
    for (const name of [
      '100°C 沸水锅（直径≥ 15cm）',
      '30°C 温水锅（直径≥ 15cm）',
      '厨房纸',
      '1 个小碗',
      '烤盘',
      '保鲜膜',
      '工具',
      '主料',
      '蒸鱼盘子',
      '厨房温度计',
    ]) {
      expect(isIngredientName(name), name).toBe(false);
      expect(searchIngredients(name), name).toEqual([]);
    }
    for (const name of ['核桃', '花生', '柠檬', '苹果', '火锅牛肉卷', '锅包肉', '烤鹰嘴豆粉'])
      expect(isIngredientName(name), name).toBe(true);
    expect(ingredientMap['source:厨房纸']).toBeDefined();
    const other = rankedIngredientGroups({ 'source:厨房纸': 1000 }).find((g) => g.id === 'other')!;
    expect(other.items.some((i) => i.name === '厨房纸')).toBe(false);
    expect(other.items.some((i) => i.name === '花生')).toBe(true);
  });
  it('次数高的食材排前面，未选过时保持默认次序，不更改目录', () => {
    const original = ingredients.map((i) => i.id);
    const top = (usage: Record<string, number>) =>
      rankedIngredientGroups(usage).find((g) => g.id === 'vegetable')!.items[0].id;
    expect(top({})).toBe('tomato');
    expect(top({ lettuce: 7, tomato: 2 })).toBe('lettuce');
    expect(
      rankedIngredientGroups({ 'king-oyster': 4 }).find((g) => g.id === 'mushroom')!.items[0].id,
    ).toBe('king-oyster');
    expect(ingredients.map((i) => i.id)).toEqual(original);
  });
});
