import { ingredients, mushroomIngredients } from '../data/catalog';
import { ingredientKey } from './retrieval';
import type { Ingredient } from './types';

export const ingredientGroups = [
  {
    id: 'vegetable',
    name: '蔬菜',
    defaults: ['tomato', 'potato', 'broccoli', 'carrot', 'lettuce', 'pepper', 'onion'],
  },
  { id: 'meat', name: '肉类', defaults: ['chicken', 'pork', 'beef', 'thigh', 'belly', 'ribs'] },
  { id: 'mushroom', name: '菌菇', defaults: mushroomIngredients.map((i) => i.id) },
  {
    id: 'seafood',
    name: '海鲜水产',
    defaults: ['shrimp', 'fish', 'salmon', 'cod', 'squid', 'clams'],
  },
  { id: 'eggBean', name: '蛋奶豆', defaults: ['egg', 'tofu', 'soft-tofu', 'dried-tofu', 'milk'] },
  {
    id: 'staple',
    name: '主食',
    defaults: ['cooked-rice', 'noodles', 'rice', 'vermicelli', 'bread'],
  },
  {
    id: 'seasoning',
    name: '调味配料',
    defaults: ['garlic', 'ginger', 'scallion', 'oil', 'salt', 'soy'],
  },
  { id: 'other', name: '其他食材', defaults: [] },
];
const fungi = new Set([...mushroomIngredients.map((i) => i.id), 'wood-ear']);
const aromatics = new Set(['garlic', 'ginger', 'scallion', 'cilantro']);
export function ingredientGroup(i: Ingredient) {
  if (fungi.has(i.id)) return 'mushroom';
  if (aromatics.has(i.id) || i.category === '调味品') return 'seasoning';
  if (i.category === '蔬菜') return 'vegetable';
  if (i.category === '肉禽') return 'meat';
  if (i.category === '水产') return 'seafood';
  if (i.category === '蛋奶豆') return 'eggBean';
  if (i.category === '主食') return 'staple';
  // Browsing groups do not change ingredient identity or nutritional matching.
  if (/菇|木耳|菌/.test(i.name)) return 'mushroom';
  if (/虾|鱼|蟹|蛤|贝|鱿|蚝|鲍|海参/.test(i.name)) return 'seafood';
  if (/蛋|豆腐|豆干|牛奶|酸奶|奶酪|豆浆/.test(i.name)) return 'eggBean';
  if (/猪|牛|羊|鸡|鸭|鹅|肉|排骨|香肠/.test(i.name)) return 'meat';
  if (/米|面条|面粉|粉丝|面包|馒头|燕麦/.test(i.name)) return 'staple';
  if (/菜|瓜|茄|萝卜|笋|藕|芹|菠菜|豇豆|土豆/.test(i.name)) return 'vegetable';
  return 'other';
}
export function rankedIngredientGroups(usage: Record<string, number>) {
  return ingredientGroups.map((group) => ({
    ...group,
    items: ingredients
      .filter((i) => ingredientGroup(i) === group.id)
      .sort((a, b) => {
        const habit =
          (usage[ingredientKey({ ingredientId: b.id, name: b.name })] || 0) -
          (usage[ingredientKey({ ingredientId: a.id, name: a.name })] || 0);
        const position = (i: Ingredient) => {
          const index = group.defaults.indexOf(i.id);
          return index < 0 ? 1000 + Number(i.catalogOrigin === 'recipe') : index;
        };
        return habit || position(a) - position(b) || a.name.localeCompare(b.name, 'zh-CN');
      }),
  }));
}
