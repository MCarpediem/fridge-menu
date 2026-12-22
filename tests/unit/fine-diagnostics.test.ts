import { describe, it, expect } from 'vitest';
import { recommend, evaluate, inventoryGaps } from '../../src/domain/engine';
import { recipeMap } from '../../src/data/catalog';
import { defaults, type Lot } from '../../src/domain/types';
import { roughIngredientsFromInventory } from '../../src/services/rough';
const lot = (
  ingredientId: string | null,
  quantityGrams: number | null = null,
  customName = '',
): Lot => ({
  id: crypto.randomUUID(),
  ingredientId,
  quantityGrams,
  customName,
  plannedUseDate: null,
  revision: 1,
});
describe('精细无结果的具体诊断', () => {
  it('截图五食材不能自动假设有米饭或油盐，缺口示例实际使用已有食材', () => {
    const input = [
      lot('lettuce'),
      lot('potato'),
      lot('pepper'),
      lot('chicken'),
      lot(null, null, '豆角'),
    ];
    const r = recommend(defaults, input);
    expect(r.menus).toHaveLength(0);
    expect(r.diagnostics['食材不足']).toBeGreaterThan(0);
    const gaps = inventoryGaps(r.closest[0].menu);
    expect(gaps.matchedMain.length).toBeGreaterThan(0);
    expect(
      gaps.main.some(
        (m) =>
          m.ingredientId === 'cooked-rice' ||
          m.ingredientId === 'rice' ||
          m.ingredientId === 'noodles' ||
          m.ingredientId === 'sweet-potato',
      ),
    ).toBe(true);
    expect(gaps.seasonings.some((m) => m.ingredientId === 'oil')).toBe(true);
  });
  it('未知数量不计作确定缺量，已知不足显示实际克数；调料与主食材分开', () => {
    const { menu } = evaluate(
      [recipeMap['tomato-egg-rice']],
      defaults,
      [lot('egg'), lot('tomato', 50), lot('cooked-rice', 100), lot('oil', 2)],
      0,
    );
    const gaps = inventoryGaps(menu);
    expect(gaps.main.some((m) => m.ingredientId === 'egg')).toBe(false);
    expect(gaps.main.find((m) => m.ingredientId === 'cooked-rice')?.missing).toBe(120);
    expect(gaps.seasonings.find((m) => m.ingredientId === 'oil')?.missing).toBe(6);
    expect(gaps.matchedMain.some((m) => m.ingredientId === 'egg')).toBe(true);
  });
  it('待确认的常备调料不再当缺料，但不会取消热量与用量核算', () => {
    const c = { ...defaults, pantry: ['oil', 'salt'] };
    const { menu } = evaluate([recipeMap['tomato-egg-rice']], c, [lot('tomato'), lot('egg')], 0);
    const gaps = inventoryGaps(menu);
    expect(gaps.seasonings).toHaveLength(0);
    expect(menu.matches.find((m) => m.ingredientId === 'oil')?.status).toBe('unknown');
    expect(menu.requirements.oil).toBe(8);
    expect(menu.kcal).toBeGreaterThan(0);
  });
  it('库存转粗略清单按可用批次去重，排除零量、过期与调料，保留自定义准确名称', () => {
    const input = [
      lot('chicken'),
      lot('chicken', 300),
      lot('oil', 200),
      lot('tomato', 0),
      { ...lot('egg', 200), plannedUseDate: '2000-01-01' },
      lot(null, 500, '豆角'),
    ];
    const list = roughIngredientsFromInventory(input, '2026-12-22');
    expect(list.map((i) => i.name)).toEqual(['鸡胸肉', '豆角']);
    expect(list[1].ingredientId).toBeNull();
    expect(input[0].quantityGrams).toBeNull();
  });
});
