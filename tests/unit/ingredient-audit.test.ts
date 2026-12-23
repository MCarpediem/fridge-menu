import { describe, expect, it } from 'vitest';
import {
  canonicalIngredientId,
  findIngredientsByName,
  ingredientMap,
  searchIngredients,
  selectableIngredients,
} from '../../src/data/catalog';
import { reviewedChoices } from '../../src/data/ingredient-choices';
import { isIngredientName } from '../../src/data/ingredient-names';
import { ingredientGroup, rankedIngredientGroups } from '../../src/domain/ingredient-groups';

const rejected = [
  '葱，姜',
  '葱，姜，蒜',
  '葱、姜',
  '葱、姜、蒜',
  '大葱、姜、大蒜、干辣椒',
  '鸡蛋鸭蛋鹅蛋鸵鸟蛋等蛋类',
  '煎蛋或太阳蛋',
  '昂刺鱼或者沙光鱼',
  '青椒、苦瓜、茄子、田螺、豆腐、香菇、南瓜花',
  '酸笋包、花生包、豆皮包、木耳包等配料包',
  '柚子、笋、冬瓜、香芋、蒜、番茄、豆芽、蛋、香菌',
  '牛排，参见如何选择不同种类的牛排',
  '菜类材料',
  '菜码',
  '配菜',
  '李大厨牌子的炒菜料',
  '李大厨牌子的肉香味',
  '闽星茶树菇',
  '安琪干酵母粉',
  '厨房纸',
  '100°C 沸水锅（直径≥ 15cm）',
  '面包机',
  '32 厘米以上的炒锅一个(锅太小难炒',
];

describe('全部食材选项审校', () => {
  it.each(rejected)('原文杂项 %s 不进入分类、搜索或精确选项', (name) => {
    expect(findIngredientsByName(name)).toEqual([]);
    expect(searchIngredients(name)).toEqual([]);
    expect(isIngredientName(name)).toBe(false);
    for (const group of rankedIngredientGroups({}))
      expect(group.items.some((i) => i.name === name)).toBe(false);
  });

  it('所有可选项都显式审核、一个格子一项，没有同名和品牌或说明', () => {
    expect(selectableIngredients.length).toBeGreaterThan(250);
    expect(new Set(selectableIngredients.map((i) => i.name)).size).toBe(
      selectableIngredients.length,
    );
    expect(new Set(selectableIngredients.map((i) => i.id)).size).toBe(selectableIngredients.length);
    const approvedIds = new Set(reviewedChoices.map((i) => i.id));
    for (const item of selectableIngredients) {
      expect(isIngredientName(item.name), item.name).toBe(true);
      expect(/[、，,;；/]|或者|\bor\b|牌|配菜|菜码|材料|参见/.test(item.name), item.name).toBe(
        false,
      );
      expect(item.catalogOrigin === 'standard' || approvedIds.has(item.id), item.name).toBe(true);
    }
  });

  it.each([
    ['内脂豆腐', '内酯豆腐', 'source:内酯豆腐'],
    ['白蘑菇', '口蘑', 'button'],
    ['金菇', '金针菇', 'enoki'],
    ['冬菇', '干香菇', 'dried-shiitake'],
    ['西蓝花', '西兰花', 'broccoli'],
    ['蒜薹', '蒜苔', 'source:蒜苔'],
    ['菜椒', '甜椒', 'source:甜椒'],
    ['猪通脊肉', '猪里脊', 'pork-tenderloin'],
    ['鸡腿肉', '去骨鸡腿肉', 'thigh'],
  ])('同义项 %s 只展示为 %s', (alias, name, id) => {
    expect(findIngredientsByName(alias).map((i) => i.id)).toEqual([id]);
    expect(
      searchIngredients(alias)
        .filter((i) => i.id === id)
        .map((i) => i.name),
    ).toEqual([name]);
    expect(canonicalIngredientId(`source:${alias}`)).toBe(id);
    expect(selectableIngredients.filter((i) => [alias, name].includes(i.name))).toHaveLength(1);
  });

  it(' alternatives 用单项食材表示，并在正确类别，不自动把组合设为已拥有', () => {
    for (const name of [
      '昂刺鱼',
      '沙光鱼',
      '鸡蛋',
      '鸭蛋',
      '鹅蛋',
      '鹌鹑蛋',
      '青椒',
      '苦瓜',
      '茄子',
      '田螺',
      '南瓜花',
    ])
      expect(findIngredientsByName(name), name).toHaveLength(1);
    expect(ingredientGroup(findIngredientsByName('田螺')[0])).toBe('seafood');
    expect(ingredientGroup(findIngredientsByName('银耳')[0])).toBe('mushroom');
    expect(ingredientGroup(findIngredientsByName('内脂豆腐')[0])).toBe('eggBean');
  });

  it('干鲜、生熟与不同种类保留，历史 ID 及常选次数可读取', () => {
    expect(findIngredientsByName('干香菇')[0].id).not.toBe(findIngredientsByName('鲜香菇')[0].id);
    expect(findIngredientsByName('干木耳')[0].id).not.toBe(findIngredientsByName('泡发木耳')[0].id);
    expect(findIngredientsByName('腊肉')[0].id).not.toBe(findIngredientsByName('熟腊肉')[0].id);
    expect(findIngredientsByName('豆角')).toHaveLength(2);
    expect(findIngredientsByName('蘑菇').length).toBeGreaterThan(1);
    expect(ingredientMap['source:内脂豆腐']).toBeDefined();
    const eggBean = rankedIngredientGroups({
      'source:内脂豆腐': 5,
      'source:内酯豆腐': 3,
      egg: 7,
    }).find((g) => g.id === 'eggBean')!;
    expect(eggBean.items[0].name).toBe('内酯豆腐');
  });
});
