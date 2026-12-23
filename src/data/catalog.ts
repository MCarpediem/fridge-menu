import type { Category, Ingredient, Recipe, Role, Resource } from '../domain/types';
import sourceRecipeData from './source-recipes.json';
import { isIngredientName } from './ingredient-names';
import { reviewedChoices, standardChoiceAliases } from './ingredient-choices';
export const catalogVersion = 'demo-2026.12.22.7';
export const nutritionSources = [
  {
    id: 'demo-estimates',
    name: '开发用食材能量估值',
    version: '0.1',
    organization: '本项目开发数据',
    url: null,
    accessedAt: '2026-12-22',
    license: '待核验；不得作为正式营养数据发布',
    verified: false,
    basis: '每 100 克可食部；按条目标注生熟状态',
  },
];
// These are deliberately unverified development estimates, never reviewed production data.
const groups: [Category, [string, string, number | null, string?][]][] = [
  [
    '蔬菜',
    [
      ['tomato', '番茄', 18, '西红柿'],
      ['potato', '土豆', 77, '马铃薯'],
      ['broccoli', '西兰花', 34],
      ['carrot', '胡萝卜', 41],
      ['cucumber', '黄瓜', 15],
      ['pepper', '青椒', 22],
      ['onion', '洋葱', 40],
      ['cabbage', '卷心菜', 25, '包菜'],
      ['napa', '大白菜', 16],
      ['spinach', '菠菜', 23],
      ['lettuce', '生菜', 15],
      ['bokchoy', '小白菜', 13, '青菜'],
      ['celery', '芹菜', 16],
      ['eggplant', '茄子', 25],
      ['zucchini', '西葫芦', 17],
      ['pumpkin', '南瓜', 26],
      ['corn', '鲜玉米粒', 86],
      ['peas', '豌豆', 81],
      ['beans', '四季豆', 31, '豆角、菜豆'],
      ['long-beans', '长豆角（豇豆）', null, '豆角、长豆角、豇豆'],
      ['mushroom', '鲜香菇', 34, '香菇、蘑菇、菌菇'],
      ['button', '口蘑', 22, '蘑菇、菌菇'],
      ['enoki', '金针菇', 37, '蘑菇、菌菇'],
      ['oyster-mushroom', '平菇', null, '蘑菇、菌菇'],
      ['king-oyster', '杏鲍菇', null, '蘑菇、菌菇'],
      ['crab-mushroom', '蟹味菇', null, '蘑菇、菌菇'],
      ['white-shimeji', '白玉菇', null, '蘑菇、菌菇'],
      ['seafood-mushroom', '海鲜菇', null, '蘑菇、菌菇'],
      ['tea-tree-mushroom', '鲜茶树菇', null, '茶树菇、蘑菇、菌菇'],
      ['dried-shiitake', '干香菇', null, '干冬菇、蘑菇、菌菇'],
      ['wood-ear', '泡发木耳', 27],
      ['lotus', '莲藕', 74],
      ['radish', '白萝卜', 18],
      ['yam', '山药', 57],
      ['sweet-potato', '红薯', 86],
      ['leek', '韭菜', 30],
      ['scallion', '小葱', 32],
      ['ginger', '生姜', 80],
      ['garlic', '大蒜', 149],
      ['cilantro', '香菜', 23],
      ['snow-peas', '荷兰豆', 42],
      ['asparagus', '芦笋', 20],
      ['seaweed', '干紫菜', 250],
      ['kelp', '泡发海带', 16],
    ],
  ],
  [
    '肉禽',
    [
      ['chicken', '鸡胸肉', 120],
      ['thigh', '去骨鸡腿肉', 144],
      ['pork', '猪瘦肉', 143],
      ['pork-tenderloin', '猪里脊', null, '猪里脊肉、里脊猪肉'],
      ['pork-trotter', '猪蹄', null],
      ['pork-hock', '猪前肘', null, '猪前肘肉'],
      ['pork-skin', '猪皮', null],
      ['belly', '五花肉', 395, '猪五花肉'],
      ['beef', '牛瘦肉', 125],
      ['ribs', '猪排骨可食部', 264],
      ['mince', '猪肉末', 220, '猪肉馅'],
      ['duck', '去皮鸭肉', 201],
      ['ham', '火腿', 145],
    ],
  ],
  [
    '水产',
    [
      ['shrimp', '虾仁', 85],
      ['fish', '鱼片', 100],
      ['salmon', '三文鱼', 208],
      ['cod', '鳕鱼', 82],
      ['squid', '鱿鱼', 92],
      ['clams', '蛤蜊肉', 74],
      ['tuna', '水浸金枪鱼', 116],
    ],
  ],
  [
    '蛋奶豆',
    [
      ['egg', '鸡蛋', 144],
      ['tofu', '北豆腐', 81],
      ['soft-tofu', '嫩豆腐', 55],
      ['dried-tofu', '豆腐干', 142],
      ['milk', '纯牛奶', 61],
      ['yogurt', '原味酸奶', 72],
      ['cheese', '奶酪', 350],
      ['edamame', '去壳毛豆', 121],
      ['soybeans', '泡发黄豆', 150],
      ['soy-milk', '无糖豆浆', 31],
    ],
  ],
  [
    '主食',
    [
      ['rice', '生大米', 346],
      ['cooked-rice', '熟米饭', 116, '剩米饭'],
      ['noodles', '干面条', 350],
      ['vermicelli', '干粉丝', 338],
      ['oats', '燕麦片', 379],
      ['flour', '小麦面粉', 364],
      ['bread', '全麦面包', 247],
      ['millet', '小米', 361],
      ['buckwheat', '干荞麦面', 340],
      ['rice-noodles', '干米粉', 350],
    ],
  ],
  [
    '调味品',
    [
      ['oil', '食用油', 884],
      ['salt', '盐', 0],
      ['soy', '生抽', 60, '酱油'],
      ['dark-soy', '老抽', 60],
      ['vinegar', '米醋', 21],
      ['sugar', '白糖', 400],
      ['sesame-oil', '香油', 884],
      ['starch', '玉米淀粉', 381],
      ['pepper-powder', '黑胡椒', 251],
      ['chili', '干辣椒', 282],
      ['oyster', '蚝油', 95],
      ['bean-paste', '豆瓣酱', 180],
      ['sesame', '白芝麻', 573],
      ['curry', '咖喱粉', 325],
    ],
  ],
  [
    '其他',
    [
      ['peanut', '花生', 567],
      ['walnut', '核桃', 654],
      ['raisins', '葡萄干', 299],
      ['lemon', '柠檬', 29],
      ['apple', '苹果', 52],
      ['banana', '香蕉', 89],
    ],
  ],
];
const cooked = new Set(['cooked-rice']);
const ready = new Set(['ham', 'tuna', 'milk', 'yogurt', 'cheese', 'soy-milk', 'bread']);
const allergenMap: Record<string, string[]> = {
  egg: ['蛋'],
  milk: ['乳'],
  yogurt: ['乳'],
  cheese: ['乳'],
  tofu: ['大豆'],
  'soft-tofu': ['大豆'],
  'dried-tofu': ['大豆'],
  edamame: ['大豆'],
  soybeans: ['大豆'],
  'soy-milk': ['大豆'],
  soy: ['大豆', '小麦'],
  'dark-soy': ['大豆', '小麦'],
  noodles: ['小麦'],
  flour: ['小麦'],
  bread: ['小麦'],
  buckwheat: ['小麦'],
  shrimp: ['甲壳类'],
  fish: ['鱼'],
  salmon: ['鱼'],
  cod: ['鱼'],
  tuna: ['鱼'],
  squid: ['软体水产'],
  clams: ['软体水产'],
  oyster: ['软体水产', '大豆', '小麦'],
  'bean-paste': ['大豆', '小麦'],
  peanut: ['花生'],
  walnut: ['坚果'],
  sesame: ['芝麻'],
  'sesame-oil': ['芝麻'],
};
const units: Record<string, [string, number]> = {
  egg: ['个', 50],
  tomato: ['个', 150],
  potato: ['个', 180],
  carrot: ['根', 150],
  cucumber: ['根', 200],
  onion: ['个', 200],
  tofu: ['块', 300],
  milk: ['袋', 250],
  bread: ['片', 30],
};
const baseIngredients: Ingredient[] = groups.flatMap(([category, rows]) =>
  rows.map(([id, name, kcal, aliases]) => ({
    catalogOrigin: 'standard' as const,
    id,
    name,
    category,
    kcalPer100g: kcal,
    aliases: aliases?.split('、') || [],
    state: cooked.has(id) ? 'cooked' : ready.has(id) ? 'readyToEat' : 'raw',
    nutritionSourceId: kcal === null ? null : 'demo-estimates',
    unitConversions: units[id]
      ? [{ unit: units[id][0], grams: units[id][1], estimated: true }]
      : [],
    allergenTags: allergenMap[id] || [],
    containsIngredientIds:
      id === 'soy' || id === 'dark-soy'
        ? ['soybeans', 'flour']
        : id === 'bean-paste'
          ? ['soybeans', 'flour']
          : id === 'oyster'
            ? ['clams', 'soybeans', 'flour']
            : [],
  })),
);
// Preserve aliases already mapped explicitly in the reviewed source import;
// otherwise names such as 猪肉 / 葱 would become duplicate, disconnected entries.
export const standardIngredients: Ingredient[] = baseIngredients.map((ingredient) => ({
  ...ingredient,
  aliases: [
    ...new Set([
      ...ingredient.aliases,
      ...sourceRecipeData.flatMap((recipe) =>
        recipe.ingredients
          .filter(
            (item) =>
              item.ingredientId === ingredient.id &&
              item.name !== ingredient.name &&
              item.name.length <= 80,
          )
          .map((item) => item.name),
      ),
    ]),
  ],
}));
// Both modes use one catalogue. Recipe-only names have stable IDs and unknown
// nutrition rather than being searchable in only one mode or treated as zero kcal.
const knownNames = new Set(standardIngredients.flatMap((i) => [i.name, ...i.aliases]));
const recipeOnlyNames = [
  ...new Set(
    sourceRecipeData.flatMap((r) =>
      r.ingredients.filter((i) => i.kind === 'food').map((i) => i.name),
    ),
  ),
].filter((name) => name.length > 0 && name.length <= 80 && !knownNames.has(name));
const legacyIngredients: Ingredient[] = [
  ...standardIngredients,
  ...recipeOnlyNames.map((name) => ({
    id: `source:${name}`,
    name,
    aliases: [],
    category: '其他' as const,
    state: 'unknown' as const,
    kcalPer100g: null,
    nutritionSourceId: null,
    unitConversions: [],
    allergenTags: [],
    containsIngredientIds: [],
    catalogOrigin: 'recipe' as const,
  })),
];
const legacyMap = new Map(legacyIngredients.map((i) => [i.id, i]));
const approvedSourceChoices: Ingredient[] = reviewedChoices.map((entry) => ({
  ...(legacyMap.get(entry.id) || {
    id: entry.id,
    kcalPer100g: null,
    nutritionSourceId: null,
    state: 'unknown' as const,
    unitConversions: [],
    allergenTags: [],
    containsIngredientIds: [],
    catalogOrigin: 'recipe' as const,
  }),
  name: entry.name,
  category: entry.category,
  aliases: entry.aliases,
}));
// The registry keeps old IDs for stored inventory and recipe snapshots. The
// picker uses only this reviewed list, never arbitrary source ingredient prose.
export const selectableIngredients: Ingredient[] = [
  ...baseIngredients.map((i) => ({
    ...i,
    aliases: [...new Set([...i.aliases, ...(standardChoiceAliases[i.id] || [])])],
  })),
  ...approvedSourceChoices,
];
const approvedById = new Map(approvedSourceChoices.map((i) => [i.id, i]));
export const ingredients: Ingredient[] = [
  ...legacyIngredients.map((i) => approvedById.get(i.id) || i),
  ...approvedSourceChoices.filter((i) => !legacyMap.has(i.id)),
];
export const ingredientMap = Object.fromEntries(ingredients.map((i) => [i.id, i]));
const normalizeName = (name: string) => name.replace(/\s/g, '').toLowerCase();
const exactChoices = new Map<string, Ingredient[]>();
const aliasChoices = new Map<string, Ingredient[]>();
for (const choice of selectableIngredients) {
  const key = normalizeName(choice.name);
  exactChoices.set(key, [...(exactChoices.get(key) || []), choice]);
  for (const name of choice.aliases) {
    const alias = normalizeName(name),
      current = aliasChoices.get(alias) || [];
    if (!current.some((i) => i.id === choice.id)) aliasChoices.set(alias, [...current, choice]);
  }
}
const canonicalIds = new Map<string, string>();
for (const choice of selectableIngredients) {
  canonicalIds.set(choice.id, choice.id);
  for (const name of [choice.name, ...choice.aliases]) {
    const legacyId = `source:${name}`;
    const candidates = selectableIngredients.filter((i) => [i.name, ...i.aliases].includes(name));
    if (candidates.length === 1) canonicalIds.set(legacyId, choice.id);
  }
}
export function canonicalIngredientId(id: string) {
  return canonicalIds.get(id) || id;
}
export const selectableIngredientMap = Object.fromEntries(
  selectableIngredients.map((i) => [i.id, i]),
);
export const mushroomIngredients = [
  'mushroom',
  'button',
  'enoki',
  'oyster-mushroom',
  'king-oyster',
  'crab-mushroom',
  'white-shimeji',
  'seafood-mushroom',
  'tea-tree-mushroom',
  'dried-shiitake',
].map((id) => ingredientMap[id]);
export function findIngredientsByName(name: string) {
  const clean = normalizeName(name);
  return exactChoices.get(clean) || aliasChoices.get(clean) || [];
}
export function resolveIngredientName(name: string) {
  const matches = findIngredientsByName(name);
  return matches.length === 1 ? matches[0] : undefined;
}
export const categories = groups.map(([c]) => c);
type Spec = [string, string, Role, string, number, string, Resource?];
// Each entry has its own quantities and method. All await independent culinary review.
const specs: Spec[] = [
  [
    'tomato-egg-rice',
    '番茄鸡蛋盖饭',
    'completeMeal',
    'cooked-rice:220,egg:100,tomato:200,oil:8,salt:1',
    12,
    '番茄切块，鸡蛋打散。热锅放油，先炒鸡蛋至凝固盛出；炒软番茄，加盐，倒回鸡蛋翻匀，充分加热后盖在热米饭上。',
  ],
  [
    'shrimp-fried-rice',
    '鲜虾蛋炒饭',
    'completeMeal',
    'cooked-rice:220,shrimp:100,egg:50,peas:40,oil:8,salt:1',
    12,
    '虾仁去虾线擦干，鸡蛋打散。炒熟鸡蛋盛出，虾仁与豌豆炒至熟透，再加米饭与鸡蛋打散翻热，盐调味。',
  ],
  [
    'chicken-rice',
    '香菇鸡肉盖饭',
    'completeMeal',
    'cooked-rice:220,chicken:130,mushroom:80,soy:8,oil:8',
    15,
    '鸡肉切小块，香菇切片。油锅翻炒鸡肉至变色，放香菇和生抽，加少量水焖至鸡肉熟透，连汁浇在热米饭上。',
  ],
  [
    'beef-rice',
    '洋葱牛肉盖饭',
    'completeMeal',
    'cooked-rice:220,beef:120,onion:100,soy:8,oil:8',
    12,
    '牛肉逆纹切薄片，洋葱切丝。热油炒软洋葱，加入牛肉与生抽，翻炒至完全熟透，与热米饭一起装盘。',
  ],
  [
    'tofu-rice',
    '家常豆腐盖饭',
    'completeMeal',
    'cooked-rice:220,tofu:160,pepper:80,soy:8,oil:8',
    14,
    '豆腐切块并吸去表面水，青椒切块。少油煎豆腐至两面定形，放青椒、生抽和少量水焖熟，浇在热米饭上。',
  ],
  [
    'pork-rice',
    '青椒肉丝盖饭',
    'completeMeal',
    'cooked-rice:220,pork:120,pepper:100,soy:8,oil:8',
    14,
    '猪肉与青椒切丝。热油先炒肉丝至完全变色，再加入青椒炒软，以生抽调味，盖在热米饭上。',
  ],
  [
    'corn-egg-rice',
    '玉米鸡蛋炒饭',
    'completeMeal',
    'cooked-rice:220,corn:80,egg:100,oil:8,salt:1',
    12,
    '鸡蛋打散炒熟盛出，玉米炒至熟透。加入米饭炒散，倒回鸡蛋，加盐翻炒至整锅热透。',
  ],
  [
    'cabbage-rice',
    '包菜肉末炒饭',
    'completeMeal',
    'cooked-rice:220,cabbage:150,mince:80,soy:8,oil:6',
    14,
    '包菜切细丝。肉末炒散至熟，放包菜炒软，再放米饭与生抽，持续翻炒至米饭热透。',
  ],
  [
    'salmon-rice',
    '香煎三文鱼配饭',
    'completeMeal',
    'cooked-rice:200,salmon:130,broccoli:120,oil:5,salt:1',
    18,
    '西兰花切小朵，少量水加盖煮熟盛出。鱼擦干撒盐，放油煎至两面着色、中心完全熟透，与热米饭和西兰花装盘。',
  ],
  [
    'curry-chicken',
    '咖喱鸡肉饭',
    'completeMeal',
    'cooked-rice:220,chicken:120,potato:100,carrot:60,curry:5,oil:8,salt:1',
    22,
    '鸡肉与蔬菜切小块。热油炒香咖喱粉，加入鸡肉炒变色，放蔬菜与适量水，小火煮至鸡肉熟透、土豆软烂，与热米饭装盘。',
  ],
  [
    'tomato-noodles',
    '番茄鸡蛋面',
    'completeMeal',
    'noodles:90,tomato:200,egg:100,oil:8,salt:1',
    15,
    '番茄切块，鸡蛋打散。锅中放油炒软番茄，加水煮沸，放干面条煮至包装要求的熟度，淋入蛋液煮至完全凝固，加盐。',
  ],
  [
    'mushroom-noodles',
    '香菇肉丝汤面',
    'completeMeal',
    'noodles:90,pork:100,mushroom:80,bokchoy:100,soy:8,oil:6',
    17,
    '猪肉切丝、香菇切片。热油炒肉丝至变色，放香菇翻炒后加水，煮沸放面条，按包装时间煮熟，加入青菜、生抽并煮至肉与菜熟透。',
  ],
  [
    'beef-noodles',
    '青菜牛肉面',
    'completeMeal',
    'noodles:90,beef:120,bokchoy:120,soy:8,oil:6',
    16,
    '牛肉切薄片，青菜洗净。锅中放油炒牛肉至变色，加水煮沸，放面条煮熟，再放青菜和生抽煮至全部熟透。',
  ],
  [
    'shrimp-noodles',
    '鲜虾蔬菜面',
    'completeMeal',
    'noodles:90,shrimp:120,carrot:60,bokchoy:100,oil:6,salt:1',
    16,
    '胡萝卜切细丝，虾仁去虾线。锅中油炒胡萝卜，加水煮沸后放面条与虾仁，按面条包装时间煮熟，放青菜和盐，确认虾仁熟透。',
  ],
  [
    'soy-noodles',
    '豆腐菌菇汤面',
    'completeMeal',
    'noodles:90,tofu:160,button:100,bokchoy:80,oil:6,salt:1',
    16,
    '豆腐切块、口蘑切片。热油炒口蘑，加水煮沸，放面条与豆腐，按包装时间煮熟，加青菜和盐再煮至熟。',
  ],
  [
    'pepper-fried-noodles',
    '青椒鸡蛋炒面',
    'completeMeal',
    'noodles:90,egg:100,pepper:120,soy:8,oil:8',
    18,
    '面条煮至包装建议熟度后沥干。鸡蛋炒熟盛出，青椒炒软，加入面条、鸡蛋和生抽翻炒热透。煮面与炒制顺次使用同一口锅。',
  ],
  [
    'rice-noodle-soup',
    '肉末青菜米粉',
    'completeMeal',
    'rice-noodles:90,mince:100,bokchoy:150,soy:8,oil:6',
    18,
    '干米粉按包装说明煮熟沥出。锅中放油炒熟肉末，加水煮沸，放青菜煮熟，再放米粉和生抽煮至热透。',
  ],
  [
    'oat-bowl',
    '南瓜牛奶燕麦碗',
    'completeMeal',
    'oats:70,pumpkin:200,milk:250,walnut:15',
    14,
    '南瓜切薄小块，加适量水煮软。加入燕麦煮至熟，倒入牛奶小火搅匀煮热，撒上掰碎的核桃。',
  ],
  [
    'potato-chicken',
    '土豆鸡肉焖饭',
    'completeMeal',
    'rice:90,chicken:130,potato:100,carrot:60,soy:8,oil:6',
    38,
    '生米淘洗放入电饭煲，按设备米量刻度加水。鸡肉和蔬菜切小块，与生抽、油拌匀铺在米上，启动煮饭程序，完成后检查鸡肉熟透并焖 5 分钟。',
    'riceCooker',
  ],
  [
    'mushroom-rice',
    '香菇毛豆焖饭',
    'completeMeal',
    'rice:90,mushroom:120,edamame:100,soy:8,oil:6',
    38,
    '生米淘洗入电饭煲，按刻度加水。香菇切片，与毛豆、生抽、油一起加入煲内，煮饭程序完成后焖 5 分钟，拌匀确认毛豆熟透。',
    'riceCooker',
  ],
  [
    'pumpkin-rice',
    '南瓜鸡肉焖饭',
    'completeMeal',
    'rice:90,pumpkin:180,chicken:120,oil:6,salt:1',
    38,
    '生米洗净入电饭煲，按刻度加水。南瓜、鸡肉切小块，加油盐拌匀铺在米上，煮饭完成后焖 5 分钟，确认鸡肉熟透。',
    'riceCooker',
  ],
  [
    'cabbage-noodles',
    '包菜豆干炒面',
    'completeMeal',
    'noodles:90,cabbage:150,dried-tofu:100,soy:8,oil:8',
    18,
    '面条按包装说明煮熟沥干。豆干、包菜切丝，锅中放油依次炒豆干与包菜，放面条和生抽翻炒至完全热透。',
  ],
  [
    'rice-bowl',
    '热米饭',
    'staple',
    'cooked-rice:220',
    5,
    '把熟米饭放锅中，加少量水，盖上盖子用小火加热至整份热透。冷藏剩米饭应充分复热。',
  ],
  [
    'steamed-rice',
    '电饭煲米饭',
    'staple',
    'rice:80',
    35,
    '生米淘洗后放入电饭煲，按设备对应刻度加水。启动煮饭，程序完成后焖 5 分钟再松饭；实际以设备程序为准。',
    'riceCooker',
  ],
  [
    'plain-noodles',
    '清汤面',
    'staple',
    'noodles:80,salt:0.5',
    12,
    '水煮沸后放干面条，按包装时间煮至无硬芯，用盐调味，保留适量面汤装碗。',
  ],
  [
    'millet-porridge',
    '小米南瓜粥',
    'staple',
    'millet:65,pumpkin:120',
    30,
    '小米淘洗、南瓜切小块。加足水煮沸转小火，保持轻微沸腾并偶尔搅拌，煮至小米开花、南瓜软烂。',
  ],
  [
    'sweet-potato-pan',
    '焖红薯',
    'staple',
    'sweet-potato:300',
    25,
    '红薯去皮切约两厘米小块，加水至半没过红薯，加盖小火焖至筷子可以轻易穿透，注意补水避免烧干。',
  ],
  [
    'oat-porridge',
    '原味燕麦粥',
    'staple',
    'oats:70,milk:150',
    12,
    '燕麦加水煮至软熟，再倒入牛奶，小火搅拌加热至温热，避免溢锅。',
  ],
  [
    'tomato-egg',
    '番茄炒蛋',
    'protein',
    'egg:100,tomato:200,oil:8,salt:1',
    10,
    '番茄切块，鸡蛋打散。热锅放油炒蛋至凝固盛出，放番茄炒出汁，加盐，再倒回鸡蛋翻炒至熟透。',
  ],
  [
    'broccoli-chicken',
    '西兰花炒鸡胸',
    'protein',
    'chicken:130,broccoli:180,oil:8,salt:1',
    16,
    '西兰花切小朵，锅中加水煮熟沥出。鸡胸切薄片，热油炒至熟透，加入西兰花和盐翻匀。焯菜和炒菜顺次进行。',
  ],
  [
    'pepper-pork',
    '青椒炒肉丝',
    'protein',
    'pork:120,pepper:150,soy:8,oil:8',
    14,
    '猪肉与青椒切细丝。锅中放油先炒肉丝至完全变色，再放青椒和生抽，继续翻炒至全部熟透。',
  ],
  [
    'onion-beef',
    '洋葱炒牛肉',
    'protein',
    'beef:130,onion:150,soy:8,oil:8',
    14,
    '牛肉逆纹切片，洋葱切丝。热油炒软洋葱，再放牛肉和生抽，翻炒至牛肉中心熟透。',
  ],
  [
    'home-tofu',
    '香煎家常豆腐',
    'protein',
    'tofu:200,pepper:100,soy:8,oil:10',
    16,
    '豆腐切厚片并擦干，青椒切块。油锅把豆腐两面煎至定形，放青椒、生抽与少量水，焖煮至入味。',
  ],
  [
    'mince-tofu',
    '肉末烧豆腐',
    'protein',
    'soft-tofu:200,mince:80,soy:8,oil:6',
    14,
    '嫩豆腐切块。锅中加油炒散肉末至变色，加水、生抽和豆腐，小火煮至肉末熟透，轻轻推匀。',
  ],
  [
    'leek-egg',
    '韭菜炒鸡蛋',
    'protein',
    'leek:150,egg:100,oil:8,salt:1',
    9,
    '韭菜洗净切段，鸡蛋加盐打散。锅中热油炒鸡蛋至凝固，加入韭菜快速翻炒至熟。',
  ],
  [
    'shrimp-egg',
    '虾仁滑蛋',
    'protein',
    'shrimp:120,egg:100,oil:8,salt:1',
    10,
    '虾仁去虾线洗净擦干，鸡蛋加盐打散。热油将虾仁炒至熟透，倒入蛋液轻推，炒至蛋液完全凝固。',
  ],
  [
    'celery-dried-tofu',
    '芹菜炒香干',
    'protein',
    'celery:180,dried-tofu:120,soy:8,oil:8',
    12,
    '芹菜与豆干切细条。油锅先炒豆干，加入芹菜炒至断生，再以生抽调味，继续翻炒熟透。',
  ],
  [
    'mushroom-chicken',
    '香菇炒鸡肉',
    'protein',
    'chicken:140,mushroom:130,soy:8,oil:8',
    16,
    '鸡肉切薄片、香菇切片。热油炒鸡肉变色，加香菇与生抽，加少量水焖煮至鸡肉完全熟透。',
  ],
  [
    'potato-beef',
    '土豆炖牛肉',
    'protein',
    'beef:150,potato:160,carrot:80,soy:10,oil:8',
    55,
    '牛肉切小块，土豆胡萝卜切块。油锅炒牛肉变色，加水和生抽炖约 30 分钟，再放蔬菜炖至软烂、牛肉熟透；较老部位可能需要更久。',
  ],
  [
    'pan-cod',
    '香煎鳕鱼',
    'protein',
    'cod:180,oil:8,salt:1,lemon:15',
    15,
    '鳕鱼解冻后擦干，轻撒盐。油锅中小火煎鱼，两面煎至定形且中心完全熟透，出锅前挤少量柠檬汁。',
  ],
  [
    'cucumber-shrimp',
    '黄瓜炒虾仁',
    'protein',
    'cucumber:180,shrimp:130,oil:8,salt:1',
    12,
    '黄瓜切片，虾仁去虾线擦干。热油先炒虾仁至熟透，再放黄瓜和盐，翻炒至黄瓜断生。',
  ],
  [
    'cumin-tofu',
    '黑椒煎豆腐',
    'protein',
    'tofu:220,pepper-powder:1,oil:10,salt:1',
    14,
    '豆腐切片吸干水，撒盐和黑胡椒。锅中放油，中小火将豆腐两面煎至金黄，确认中心充分加热。',
  ],
  [
    'edamame-egg',
    '毛豆炒蛋',
    'protein',
    'edamame:130,egg:100,oil:8,salt:1',
    15,
    '毛豆加水煮至熟透后沥出。鸡蛋打散，热油炒至凝固，放入熟毛豆和盐翻炒均匀。',
  ],
  [
    'garlic-broccoli',
    '蒜香西兰花',
    'vegetable',
    'broccoli:220,garlic:8,oil:6,salt:1',
    10,
    '西兰花切小朵洗净，蒜切末。热油炒香蒜末，加入西兰花与少量水，加盖焖熟，开盖加盐翻匀。',
  ],
  [
    'stir-cabbage',
    '清炒手撕包菜',
    'vegetable',
    'cabbage:250,garlic:6,oil:7,salt:1',
    10,
    '包菜撕成小片并沥干。热油炒香蒜末，加入包菜持续翻炒至软熟，加盐调味。',
  ],
  [
    'garlic-spinach',
    '蒜蓉菠菜',
    'vegetable',
    'spinach:250,garlic:6,oil:6,salt:1',
    10,
    '菠菜洗净焯水后沥出。油锅炒香蒜末，加入菠菜和盐，翻炒至充分加热。',
  ],
  [
    'carrot-zucchini',
    '胡萝卜炒西葫芦',
    'vegetable',
    'carrot:100,zucchini:180,oil:6,salt:1',
    12,
    '胡萝卜、西葫芦切薄片。油锅先炒胡萝卜，加入少量水焖软，再加入西葫芦炒熟，盐调味。',
  ],
  [
    'vinegar-potato',
    '醋溜土豆丝',
    'vegetable',
    'potato:200,vinegar:10,oil:8,salt:1',
    14,
    '土豆切细丝，清水洗去表面淀粉并沥干。热油炒土豆丝至熟透，加入米醋和盐，翻炒均匀。',
  ],
  [
    'mushroom-bokchoy',
    '香菇小白菜',
    'vegetable',
    'mushroom:100,bokchoy:180,oil:6,salt:1',
    12,
    '香菇切片，小白菜分开菜梗与叶。热油炒香菇，加少量水焖熟，再加入菜梗、菜叶依次炒至熟，放盐。',
  ],
  [
    'braised-eggplant',
    '家常烧茄子',
    'vegetable',
    'eggplant:250,soy:8,garlic:6,oil:12',
    18,
    '茄子切条。锅中放油炒茄子至软，放蒜末、生抽和少量水，加盖焖至完全软熟。',
  ],
  [
    'green-beans',
    '焖烧四季豆',
    'vegetable',
    'beans:250,garlic:8,oil:8,salt:1',
    20,
    '四季豆去筋切段。热油炒香蒜，加入四季豆与足量水，加盖焖至少 12 分钟至完全熟透无生硬口感，不可生食。',
  ],
  [
    'long-beans-pan',
    '蒜香长豆角',
    'vegetable',
    'long-beans:250,garlic:8,oil:8,salt:1',
    18,
    '长豆角洗净去两端，切成约四厘米的段，大蒜切末。热油炒香蒜末，放入长豆角翻炒，加入适量水，加盖焖煮至豆角完全熟软无生硬口感，加盐翻匀。烹饪时间以熟度为准。',
  ],
  [
    'snow-peas-carrot',
    '荷兰豆炒胡萝卜',
    'vegetable',
    'snow-peas:170,carrot:80,oil:6,salt:1',
    12,
    '荷兰豆去筋，胡萝卜切薄片。油锅先炒胡萝卜，放荷兰豆和少量水，焖至完全熟透，加盐。',
  ],
  [
    'lotus-wood-ear',
    '木耳炒莲藕',
    'vegetable',
    'lotus:180,wood-ear:80,vinegar:6,oil:6,salt:1',
    14,
    '莲藕切薄片，泡发木耳撕小朵。热油依次炒莲藕和木耳，加少量水焖熟，以盐和米醋调味。',
  ],
  [
    'braised-radish',
    '清焖白萝卜',
    'vegetable',
    'radish:300,soy:8,oil:5',
    20,
    '白萝卜切小块。油锅翻炒萝卜，加生抽与适量水，盖上锅盖焖至可以轻易穿透，开盖略收汁。',
  ],
  [
    'garlic-lettuce',
    '蒜香生菜',
    'vegetable',
    'lettuce:250,garlic:8,oil:6,salt:1',
    8,
    '生菜洗净沥干、蒜切末。热油小火炒香蒜末，加入生菜翻炒至软熟，加盐出锅。',
  ],
  [
    'tomato-egg-soup',
    '番茄蛋花汤',
    'soup',
    'tomato:180,egg:50,oil:3,salt:1',
    12,
    '番茄切块，油锅炒软后加水煮沸。鸡蛋打散，沿沸腾的汤缓缓淋入，煮至蛋花完全凝固，加盐。',
  ],
  [
    'seaweed-soup',
    '紫菜蛋花汤',
    'soup',
    'seaweed:3,egg:50,salt:1,sesame-oil:2',
    8,
    '锅中水煮沸，加入紫菜煮开，缓缓淋入蛋液煮至完全凝固，以盐和香油调味。',
  ],
  [
    'tofu-mushroom-soup',
    '菌菇豆腐汤',
    'soup',
    'soft-tofu:150,button:100,oil:3,salt:1',
    14,
    '口蘑切片、豆腐切块。锅中少油炒香口蘑，加水煮沸，放豆腐小火煮透，盐调味。',
  ],
  [
    'radish-rib-soup',
    '萝卜排骨汤',
    'soup',
    'ribs:150,radish:200,ginger:6,salt:1',
    55,
    '排骨可食部对应的带骨排骨冷水焯去浮沫并洗净。重新加水与姜片炖约 30 分钟，放萝卜继续炖至肉熟透且萝卜软烂，加盐。',
  ],
  [
    'kelp-tofu-soup',
    '海带豆腐汤',
    'soup',
    'kelp:100,tofu:150,oil:3,salt:1',
    18,
    '泡发海带洗净切小片、豆腐切块。锅中加水和海带煮至软，加入豆腐煮透，放盐和油。',
  ],
  [
    'corn-carrot-soup',
    '玉米胡萝卜汤',
    'soup',
    'corn:100,carrot:150,egg:50,salt:1',
    18,
    '胡萝卜切小丁，与玉米加水煮至熟软。鸡蛋打散，缓缓淋入沸汤，煮至凝固，加盐调味。',
  ],
];
export const recipes: Recipe[] = specs.map(([id, name, role, items, minutes, method, device]) => {
  const passive = device === 'riceCooker';
  const equipment: Resource[] = passive ? ['riceCooker'] : ['burner', 'wok'];
  return {
    id,
    revision: 1,
    name,
    role,
    tags: items.includes('tofu:') || items.includes('egg:') ? ['蛋豆'] : [],
    baseServings: 1,
    minServings: 1,
    maxServings: 6,
    ingredients: items.split(',').map((pair) => {
      const [ingredientId, amount] = pair.split(':');
      return { ingredientId, gramsAtBaseServings: Number(amount), optional: false, enabled: true };
    }),
    requiredEquipment: equipment,
    reviewStatus: 'draft',
    provenance: {
      statement: '本项目原创开发配方，尚待独立人工试做、用时与营养审核。',
      nutritionSourceIds: ['demo-estimates'],
      reviewedBy: null,
      updatedAt: '2026-12-22',
    },
    stages: [
      {
        id: 'prep',
        label: '清洗与备菜',
        minutes: 3,
        dependsOn: [],
        resources: ['cook'],
        perServingMinutes: 1,
      },
      {
        id: 'heat',
        label: passive ? '电饭煲烹煮（含焖饭）' : '预热与烹饪',
        minutes: Math.max(1, minutes - 4),
        dependsOn: ['prep'],
        resources: passive ? ['riceCooker'] : ['cook', 'burner', 'wok'],
        batchSize: passive ? 6 : 2,
      },
      {
        id: 'finish',
        label: '装盘与清理切换',
        minutes: 1,
        dependsOn: ['heat'],
        resources: ['cook'],
      },
    ],
    steps: [
      { id: 's1', stageId: 'prep', text: '按用量备好食材；肉类与蔬菜使用清洁分开的刀具和砧板。' },
      { id: 's2', stageId: 'heat', text: method },
      {
        id: 's3',
        stageId: 'finish',
        text: '确认需要熟制的食材已熟透，装盘并清理操作台。用时为开发估算，实际以食材熟度为准。',
      },
    ],
  };
});
export const recipeMap = Object.fromEntries(recipes.map((r) => [r.id, r]));
export function searchIngredients(query: string) {
  const q = query.replace(/\s/g, '').toLowerCase();
  return selectableIngredients.filter(
    (i) =>
      isIngredientName(i.name) &&
      [i.name, ...i.aliases].some((n) => n.replace(/\s/g, '').toLowerCase().includes(q)),
  );
}
