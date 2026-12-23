import { selectableIngredients, mushroomIngredients, canonicalIngredientId } from '../data/catalog';
import { ingredientKey } from './retrieval';
import type { Ingredient } from './types';
import { isIngredientName } from '../data/ingredient-names';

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
  { id: 'other', name: '其他食材', defaults: [] },
];
const fungi = new Set([
  ...mushroomIngredients.map((i) => i.id),
  'wood-ear',
  'source:干木耳',
  'source:银耳',
  'source:虫草花',
]);
const aromatics = new Set(['garlic', 'ginger', 'scallion', 'cilantro']);
export function ingredientGroup(i: Ingredient) {
  if (fungi.has(i.id)) return 'mushroom';
  if (aromatics.has(i.id) || i.category === '调味品') return 'seasoning';
  if (i.category === '蔬菜') return 'vegetable';
  if (i.category === '肉禽') return 'meat';
  if (i.category === '水产') return 'seafood';
  if (i.category === '蛋奶豆') return 'eggBean';
  if (i.category === '主食') return 'staple';
  return 'other';
}
export function rankedIngredientGroups(usage: Record<string, number>) {
  const counts: Record<string, number> = {};
  for (const [id, count] of Object.entries(usage)) {
    const canonical = canonicalIngredientId(id);
    counts[canonical] = (counts[canonical] || 0) + count;
  }
  return ingredientGroups.map((group) => ({
    ...group,
    items: selectableIngredients
      .filter((i) => isIngredientName(i.name) && ingredientGroup(i) === group.id)
      .sort((a, b) => {
        const habit =
          (counts[ingredientKey({ ingredientId: b.id, name: b.name })] || 0) -
          (counts[ingredientKey({ ingredientId: a.id, name: a.name })] || 0);
        const position = (i: Ingredient) => {
          const index = group.defaults.indexOf(i.id);
          return index < 0 ? 1000 + Number(i.catalogOrigin === 'recipe') : index;
        };
        return habit || position(a) - position(b) || a.name.localeCompare(b.name, 'zh-CN');
      }),
  }));
}
