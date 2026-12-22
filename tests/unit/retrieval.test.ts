import { describe, it, expect } from 'vitest';
import {
  ingredientKey,
  retrieveRecipes,
  sourceRecipes,
  sourceRecipeMap,
} from '../../src/domain/retrieval';
import type { RoughIngredient } from '../../src/domain/source-types';
const selected: RoughIngredient[] = [
  { id: 'egg', ingredientId: 'egg', name: '鸡蛋' },
  { id: 'tomato', ingredientId: 'tomato', name: '番茄' },
];
describe('具体菜谱检索', () => {
  it('番茄与鸡蛋能检索到有出处的固定菜谱，调料不伪装成齐全', () => {
    const hit = retrieveRecipes({ ingredients: selected, onlyAvailable: true }).find(
      (h) => h.recipe.id === 'howtocook:西红柿炒鸡蛋',
    );
    expect(hit).toBeDefined();
    expect(hit!.missing).toHaveLength(0);
    expect(hit!.seasonings.map((i) => i.ingredientId)).toContain('salt');
    expect(hit!.recipe.source.url).toContain('060a7433067336951686c23c9c9c0cf0bc87a32b');
  });
  it('只选番茄时鸡蛋显示为缺少，不进入主食材齐全结果', () => {
    const hit = retrieveRecipes({ ingredients: selected.slice(1) }).find(
      (h) => h.recipe.id === 'howtocook:西红柿炒鸡蛋',
    )!;
    expect(hit.missing.map((i) => i.ingredientId)).toContain('egg');
    expect(
      retrieveRecipes({ ingredients: selected.slice(1), onlyAvailable: true }).some(
        (h) => h.recipe.id === hit.recipe.id,
      ),
    ).toBe(false);
  });
  it('支持标准名、别名和多词查询，不会生成库外菜谱', () => {
    const hits = retrieveRecipes({ ingredients: [], query: '番茄 鸡蛋' });
    expect(hits.some((h) => h.recipe.name === '西红柿炒鸡蛋')).toBe(true);
    expect(retrieveRecipes({ ingredients: [], query: '这道不存在的菜' })).toHaveLength(0);
    for (const hit of hits) expect(sourceRecipeMap[hit.recipe.id]).toEqual(hit.recipe);
  });
  it('配料名称不包含数量，原始步骤保留乘法与子项', () => {
    const r = sourceRecipeMap['howtocook:蒜蓉西兰花'];
    expect(r.ingredients.find((i) => i.ingredientId === 'broccoli')?.name).toBe('西兰花');
    const tomato = sourceRecipeMap['howtocook:西红柿炒鸡蛋'];
    expect(tomato.steps.some((s) => s.includes('1g * 份数'))).toBe(true);
    expect(tomato.steps.length).toBe(11);
  });
  it('不会把生米视为熟米饭；自定义食材按名字准确匹配', () => {
    expect(ingredientKey({ name: '熟米饭', ingredientId: 'cooked-rice' })).not.toBe(
      ingredientKey({ name: '生米', ingredientId: 'rice' }),
    );
    expect(ingredientKey({ name: ' 蒜苔 ', ingredientId: null })).toBe(
      ingredientKey({ name: '蒜苔', ingredientId: 'source:蒜苔' }),
    );
  });
  it('来源、许可与步骤完整，所有具体菜谱 ID 唯一', () => {
    expect(sourceRecipes.length).toBeGreaterThanOrEqual(300);
    expect(new Set(sourceRecipes.map((r) => r.id)).size).toBe(sourceRecipes.length);
    expect(new Set(sourceRecipes.map((r) => r.category))).toEqual(
      new Set(['素菜', '荤菜', '水产', '主食', '汤羹', '早餐']),
    );
    for (const r of sourceRecipes) {
      expect(r.source.license).toBe('Unlicense');
      expect(r.steps.length).toBeGreaterThan(0);
      expect(r.source.url).toMatch(
        /^https:\/\/github.com\/Anduin2017\/HowToCook\/blob\/[a-f0-9]{40}\//,
      );
    }
  });
  it('扩充菜谱可按具体名称搜索，不只是增加相同标题', () => {
    for (const name of [
      '可乐鸡翅',
      '清蒸鲈鱼',
      '红烧肉',
      '日式咖喱饭',
      '燕麦鸡蛋饼',
      '玉米排骨汤',
    ]) {
      expect(
        retrieveRecipes({ ingredients: [], query: name }).some((h) => h.recipe.name.includes(name)),
      ).toBe(true);
    }
  });
});
