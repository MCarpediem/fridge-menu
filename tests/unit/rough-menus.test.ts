import { describe, it, expect } from 'vitest';
import { recommendRoughMenus, menuFoodIngredients } from '../../src/domain/rough-menus';
import { ingredientKey, sourceRecipeMap } from '../../src/domain/retrieval';
import { ingredientMap } from '../../src/data/catalog';
import type { SourceRecipe } from '../../src/domain/source-types';
const select = (ids: string[]) =>
  ids.map((id) => ({ id, ingredientId: id, name: ingredientMap[id].name }));
function fixture(id: string, food: string[], category = '素菜'): SourceRecipe {
  const r = structuredClone(sourceRecipeMap['howtocook:西红柿炒鸡蛋']);
  r.id = id;
  r.name = id;
  r.category = category;
  r.ingredients = food.map((ingredientId) => ({
    ingredientId,
    name: ingredientMap[ingredientId].name,
    original: ingredientMap[ingredientId].name,
    kind: 'food',
    optional: false,
  }));
  return r;
}
describe('粗略整餐推荐', () => {
  it('截图五种食材生成多菜一餐，优先已有鸡肉和蔬菜而非重复蛋菜', () => {
    const selected = select(['chicken', 'egg', 'lettuce', 'pepper', 'potato']);
    const result = recommendRoughMenus(selected);
    expect(result.menus).toHaveLength(3);
    expect(result.menus[0].used.some((i) => i.ingredientId === 'chicken')).toBe(true);
    for (const menu of result.menus) {
      expect(menu.recipes.length).toBeGreaterThanOrEqual(2);
      expect(menu.used.length).toBeGreaterThanOrEqual(3);
      expect(menu.missing).toHaveLength(0);
      expect(
        menu.recipes.filter((r) => menuFoodIngredients(r).every((i) => i.ingredientId === 'egg'))
          .length,
      ).toBeLessThanOrEqual(1);
      expect(menu.used.length + menu.unused.length).toBe(selected.length);
    }
    expect(
      new Set(result.menus.map((m) => m.used.map(ingredientKey).sort().join('|'))).size,
    ).toBeGreaterThan(1);
  });
  it('覆盖更多已选食材的组合优先，葱姜蒜单列待核对，不算蔬菜覆盖', () => {
    const source = [
      fixture('鸡肉', ['chicken', 'ginger']),
      fixture('青椒土豆', ['pepper', 'potato', 'garlic']),
      fixture('生菜', ['lettuce']),
      fixture('蛋一', ['egg']),
      fixture('蛋二', ['egg']),
    ];
    const result = recommendRoughMenus(select(['chicken', 'lettuce', 'potato', 'pepper', 'egg']), {
      source,
    });
    expect(result.menus[0].used.length).toBe(4);
    expect(result.menus[0].missing).toHaveLength(0);
    expect(
      result.menus[0].seasonings.some((i) => ['ginger', 'garlic'].includes(i.ingredientId!)),
    ).toBe(true);
    for (const m of result.menus)
      expect(m.recipes.filter((r) => r.id.startsWith('蛋')).length).toBeLessThanOrEqual(1);
  });
  it('每道菜都贡献不同的已选食材，不能用相同食材多种做法填满三道', () => {
    const source = [fixture('蛋一', ['egg']), fixture('蛋二', ['egg']), fixture('蛋三', ['egg'])];
    expect(recommendRoughMenus(select(['egg']), { source }).menus).toHaveLength(0);
    expect(recommendRoughMenus(select(['egg', 'lettuce']), { source }).menus).toHaveLength(0);
  });
  it('全餐合并缺料与调料并去重，可补料方案明确列出缺少食材', () => {
    const source = [
      fixture('鸡肉土豆', ['chicken', 'potato']),
      fixture('青椒土豆', ['pepper', 'potato']),
    ];
    const r = recommendRoughMenus(select(['chicken', 'pepper']), { source });
    expect(r.menus).toHaveLength(1);
    expect(r.menus[0].missing.map((i) => i.ingredientId)).toEqual(['potato']);
  });
  it('未选米面时不能假装有主食；有米饭肉蛋固定成餐可单道推荐', () => {
    const rice = fixture('固定肉蛋饭', ['cooked-rice', 'egg', 'pork'], '主食');
    const result = recommendRoughMenus(select(['cooked-rice', 'egg', 'pork']), { source: [rice] });
    expect(result.menus).toHaveLength(1);
    expect(result.menus[0].recipes).toHaveLength(1);
    expect(result.menus[0].containsStaple).toBe(true);
    const side = recommendRoughMenus(select(['egg', 'lettuce']), {
      source: [fixture('蛋', ['egg']), fixture('菜', ['lettuce'])],
    });
    expect(side.menus[0].containsStaple).toBe(false);
  });
  it('有主食材齐全的搭配时优先展示，不因为多用一种而先推缺料套餐', () => {
    const source = [
      fixture('鸡', ['chicken']),
      fixture('菜', ['lettuce']),
      fixture('青椒土豆', ['pepper', 'potato']),
    ];
    const result = recommendRoughMenus(select(['chicken', 'lettuce', 'pepper']), { source });
    expect(result.menus[0].missing.length).toBe(0);
    expect(result.menus[0].used.length).toBe(2);
  });
  it('同输入顺序稳定，换一组跳过已展示整餐，未知食材不乱配', () => {
    const input = select(['chicken', 'egg', 'lettuce', 'pepper', 'potato']);
    const a = recommendRoughMenus(input),
      b = recommendRoughMenus(input);
    expect(a.menus.map((m) => m.id)).toEqual(b.menus.map((m) => m.id));
    const next = recommendRoughMenus(input, { skip: a.menus.map((m) => m.id) });
    expect(next.menus.some((m) => a.menus.some((x) => x.id === m.id))).toBe(false);
    expect(
      recommendRoughMenus([
        { id: 'unknown', name: '无此食材', ingredientId: null },
        ...select(['egg']),
      ]).menus,
    ).toHaveLength(0);
  });
  it('相同食材清单去重，复用输入不会被推荐函数修改', () => {
    const a = select(['chicken', 'egg', 'lettuce']);
    const before = structuredClone(a);
    const result = recommendRoughMenus([...a, ...a]);
    expect(a).toEqual(before);
    expect(result.menus[0].selected).toHaveLength(3);
  });
});
