import { describe, it, expect } from 'vitest';
import {
  mushroomIngredients,
  searchIngredients,
  resolveIngredientName,
  ingredientMap,
} from '../../src/data/catalog';
import { sourceRecipeMap, retrieveRecipes } from '../../src/domain/retrieval';
import { matchInventory } from '../../src/domain/engine';
describe('菌菇食材', () => {
  it('提供十种菌菇选项，搜索蘑菇和菌菇都能找到', () => {
    expect(mushroomIngredients).toHaveLength(10);
    for (const item of mushroomIngredients) {
      expect(searchIngredients('蘑菇').some((i) => i.id === item.id)).toBe(true);
      expect(searchIngredients('菌菇').some((i) => i.id === item.id)).toBe(true);
      expect(resolveIngredientName(item.name)?.id).toBe(item.id);
    }
    expect(resolveIngredientName('蘑菇')).toBeUndefined();
  });
  it('常见名称准确映射，干香菇与鲜香菇分开，平菇不替换口蘑', () => {
    expect(resolveIngredientName('香菇')?.id).toBe('mushroom');
    expect(resolveIngredientName('干香菇')?.id).toBe('dried-shiitake');
    expect(resolveIngredientName('茶树菇')?.id).toBe('tea-tree-mushroom');
    const lot = {
      id: 'one',
      ingredientId: 'oyster-mushroom',
      customName: '',
      quantityGrams: 300,
      plannedUseDate: null,
      revision: 1,
    };
    expect(matchInventory({ button: 100 }, [lot], [])[0].status).toBe('absent');
  });
  it('新增未知热量保持 null，不伪造为零', () => {
    for (const id of [
      'oyster-mushroom',
      'king-oyster',
      'crab-mushroom',
      'white-shimeji',
      'seafood-mushroom',
      'tea-tree-mushroom',
      'dried-shiitake',
    ]) {
      expect(ingredientMap[id].kcalPer100g).toBeNull();
      expect(ingredientMap[id].nutritionSourceId).toBeNull();
    }
  });
  it('来源菜谱的蟹味菇、白玉菇、干香菇能用新标准食材匹配', () => {
    const mushrooms = sourceRecipeMap['howtocook:蚝油三鲜菇'];
    expect(mushrooms.ingredients.find((i) => i.name === '蟹味菇')?.ingredientId).toBe(
      'crab-mushroom',
    );
    expect(mushrooms.ingredients.find((i) => i.name === '白玉菇')?.ingredientId).toBe(
      'white-shimeji',
    );
    expect(
      sourceRecipeMap['howtocook:香菇滑鸡'].ingredients.find((i) => i.name === '干香菇')
        ?.ingredientId,
    ).toBe('dried-shiitake');
    const hit = retrieveRecipes({
      ingredients: [{ id: 'crab-mushroom', name: '蟹味菇', ingredientId: 'crab-mushroom' }],
    }).find((h) => h.recipe.id === mushrooms.id)!;
    expect(hit.matched.some((i) => i.ingredientId === 'crab-mushroom')).toBe(true);
  });
});
