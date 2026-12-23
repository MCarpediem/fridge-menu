import { describe, expect, it } from 'vitest';
import { ingredients, ingredientMap } from '../../src/data/catalog';
import { ingredientGroup, rankedIngredientGroups } from '../../src/domain/ingredient-groups';

describe('食材分类与个人常用排序', () => {
  it('完整目录每种食材只属于一个大类，海鲜菇不归水产', () => {
    const groups = rankedIngredientGroups({});
    const ids = groups.flatMap((g) => g.items.map((i) => i.id));
    expect(ids).toHaveLength(ingredients.length);
    expect(new Set(ids).size).toBe(ingredients.length);
    expect(ingredientGroup(ingredientMap['seafood-mushroom'])).toBe('mushroom');
    expect(ingredientGroup(ingredientMap.egg)).toBe('eggBean');
    expect(ingredientGroup(ingredientMap.garlic)).toBe('seasoning');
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
