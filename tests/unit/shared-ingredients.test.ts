import { describe, it, expect } from 'vitest';
import {
  ingredients,
  ingredientMap,
  searchIngredients,
  resolveIngredientName,
  findIngredientsByName,
  selectableIngredients,
} from '../../src/data/catalog';
import { sourceRecipes, ingredientKey, retrieveRecipes } from '../../src/domain/retrieval';
import { matchInventory, energy } from '../../src/domain/engine';
describe('粗略与精细共享食材目录', () => {
  it('原来已映射的菜谱名称继续指向同一食材，不产生断开的重复项', () => {
    expect(resolveIngredientName('猪肉')?.id).toBe('pork');
    expect(resolveIngredientName('葱')?.id).toBe('scallion');
    expect(ingredientKey({ name: '猪肉', ingredientId: null })).toBe('pork');
    expect(ingredients.some((i) => i.id === 'source:猪肉')).toBe(false);
  });
  it('猪里脊及别名是同一独立食材，不误当猪瘦肉', () => {
    for (const name of ['猪里脊', '猪里脊肉', '里脊猪肉'])
      expect(resolveIngredientName(name)?.id).toBe('pork-tenderloin');
    expect(searchIngredients('猪').some((i) => i.id === 'pork-tenderloin')).toBe(true);
    expect(ingredientMap['pork-tenderloin'].id).not.toBe('pork');
    expect(ingredientMap['pork-tenderloin'].kcalPer100g).toBeNull();
  });
  it('已审核食材在两种模式共用目录可找到，不再要求原文说明成为选项', () => {
    for (const item of selectableIngredients) {
      expect(
        searchIngredients(item.name).some((i) => i.id === item.id),
        item.name,
      ).toBe(true);
      expect(
        findIngredientsByName(item.name).map((i) => i.id),
        item.name,
      ).toEqual([item.id]);
    }
    expect(searchIngredients('李大厨牌子的炒菜料')).toEqual([]);
    const recipe = sourceRecipes.find((r) =>
      r.ingredients.some((i) => i.name === '李大厨牌子的炒菜料'),
    )!;
    expect(recipe.ingredients.some((i) => i.name === '李大厨牌子的炒菜料')).toBe(true);
  });
  it('菜谱名称条目有稳定 ID、未知计量状态和营养，不是假造数值', () => {
    const entry = resolveIngredientName('梅头猪肉')!;
    expect(entry).toBeDefined();
    expect(entry.id).toBe('source:梅头猪肉');
    expect(entry.catalogOrigin).toBe('recipe');
    expect(entry.state).toBe('unknown');
    expect(entry.kcalPer100g).toBeNull();
    expect(entry.nutritionSourceId).toBeNull();
    expect(energy({ [entry.id]: 200 }).complete).toBe(false);
  });
  it('历史粗略名称与新的目录 ID 一致，不使旧清单突然无法匹配', () => {
    expect(ingredientKey({ name: '猪里脊', ingredientId: null })).toBe('pork-tenderloin');
    expect(ingredientKey({ name: '梅头猪肉', ingredientId: null })).toBe('source:梅头猪肉');
  });
  it('精细用量按明确品种匹配，不自动拿猪瘦肉替代里脊', () => {
    const lot = {
      id: 'lot',
      ingredientId: 'pork-tenderloin',
      customName: '',
      quantityGrams: 300,
      plannedUseDate: null,
      revision: 1,
    };
    expect(matchInventory({ 'pork-tenderloin': 200 }, [lot], [])[0].status).toBe('sufficient');
    expect(matchInventory({ pork: 200 }, [lot], [])[0].status).toBe('absent');
  });
  it('来源不明的复合食材不会因获得目录 ID 就被判定符合过敏条件', () => {
    const composite = ingredients.find((i) => i.catalogOrigin === 'recipe')!;
    const r = structuredClone(sourceRecipes[0]);
    r.ingredients = [
      {
        name: composite.name,
        ingredientId: composite.id,
        original: composite.name,
        optional: false,
        kind: 'food',
      },
    ];
    expect(retrieveRecipes({ ingredients: [], allergens: ['乳'], source: [r] })).toEqual([]);
  });
});
