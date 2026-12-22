import { describe, it, expect } from 'vitest';
import {
  findIngredientsByName,
  resolveIngredientName,
  searchIngredients,
  ingredientMap,
  recipeMap,
} from '../../src/data/catalog';
import { recommend } from '../../src/domain/engine';
import { defaults, type Lot } from '../../src/domain/types';
describe('常见豆角名称与排除缺失调料', () => {
  it('豆角可搜索四季豆和长豆角，但不自动把不同种类合为同一 ID', () => {
    expect(searchIngredients('豆角').map((i) => i.id)).toEqual(
      expect.arrayContaining(['beans', 'long-beans']),
    );
    expect(findIngredientsByName('豆角')).toHaveLength(2);
    expect(resolveIngredientName('豆角')).toBeUndefined();
    expect(resolveIngredientName('四季豆')?.id).toBe('beans');
    expect(resolveIngredientName('豇豆')?.id).toBe('long-beans');
    expect(resolveIngredientName('长豆角')?.id).toBe('long-beans');
  });
  it('长豆角有独立配方，热量未知不能伪造或作为完整数据筛选', () => {
    expect(
      recipeMap['long-beans-pan'].ingredients.some((i) => i.ingredientId === 'long-beans'),
    ).toBe(true);
    expect(ingredientMap['long-beans'].kcalPer100g).toBeNull();
  });
  it('明确不用咖喱后，合格结果和缺口示例都不能再包含咖喱', () => {
    const lots: Lot[] = ['lettuce', 'potato', 'pepper', 'chicken'].map((id) => ({
      id,
      ingredientId: id,
      quantityGrams: null,
      plannedUseDate: null,
      customName: '',
      revision: 1,
    }));
    const before = recommend(defaults, lots);
    expect(before.closest.some((x) => x.menu.recipes.some((r) => r.id === 'curry-chicken'))).toBe(
      true,
    );
    const after = recommend({ ...defaults, excluded: ['curry'] }, lots);
    for (const menu of [...after.menus, ...after.closest.map((x) => x.menu)])
      expect(
        menu.recipes.flatMap((r) => r.ingredients).some((i) => i.ingredientId === 'curry'),
      ).toBe(false);
    expect(after.closest.length).toBeGreaterThan(0);
  });
});
