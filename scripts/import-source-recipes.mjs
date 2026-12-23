// Build-time import only. The deployed browser makes no requests to GitHub.
import { writeFile, mkdir } from 'node:fs/promises';
import { sourceRecipeSchema } from '../src/data/source-schema.ts';
import { selectableIngredients as standardIngredients, resolveIngredientName } from '../src/data/catalog.ts';
const names = [...new Set(standardIngredients.flatMap((i) => [i.name, ...i.aliases]))];
const standardNames = Object.fromEntries(
  names.flatMap((name) => {
    const ingredient = resolveIngredientName(name);
    return ingredient ? [[name, ingredient.id]] : [];
  }),
);
const revision = '060a7433067336951686c23c9c9c0cf0bc87a32b';
const treeResponse = await fetch(
  `https://api.github.com/repos/Anduin2017/HowToCook/git/trees/${revision}?recursive=1`,
  { headers: { 'User-Agent': 'shiwei-source-import' } },
);
if (!treeResponse.ok) throw Error(`Source tree unavailable: ${treeResponse.status}`);
const tree = await treeResponse.json();
const wanted = [
  '西红柿炒鸡蛋',
  '蒜蓉西兰花',
  '酸辣土豆丝',
  '红烧茄子',
  '炒茄子',
  '炒青菜',
  '蚝油生菜',
  '凉拌黄瓜',
  '清蒸南瓜',
  '菠菜炒鸡蛋',
  '韭菜炒蛋',
  '西葫芦炒鸡蛋',
  '手撕包菜',
  '葱煎豆腐',
  '脆皮豆腐',
  '茄子炖土豆',
  '洋葱炒鸡蛋',
  '素炒豆角',
  '凉拌木耳',
  '糖拌西红柿',
  '西红柿鸡蛋汤',
  '紫菜蛋花汤',
  '白萝卜丝清汤',
  '小米粥',
  '金针菇汤',
  '米粥',
  '洋葱炒猪肉',
  '黄瓜炒肉',
  '辣椒炒肉',
  '尖椒炒牛肉',
  '孜然牛肉',
  '香干肉丝',
  '蒜苔炒肉末',
  '肉饼炖蛋',
  '青椒土豆炒肉',
  '水煮玉米',
  '牛奶燕麦',
  '鸡蛋三明治',
  '蛋炒饭',
  '西红柿鸡蛋挂面',
  '葱油拌面',
  '汤面',
];
const aliases = {
  番茄: 'tomato',
  西红柿: 'tomato',
  鸡蛋: 'egg',
  食用油: 'oil',
  植物油: 'oil',
  油: 'oil',
  盐: 'salt',
  食盐: 'salt',
  白糖: 'sugar',
  糖: 'sugar',
  葱: 'scallion',
  小葱: 'scallion',
  葱花: 'scallion',
  香葱: 'scallion',
  大蒜: 'garlic',
  蒜: 'garlic',
  蒜瓣: 'garlic',
  生姜: 'ginger',
  姜: 'ginger',
  生抽: 'soy',
  酱油: 'soy',
  老抽: 'dark-soy',
  生菜: 'lettuce',
  蚝油: 'oyster',
  米醋: 'vinegar',
  白醋: 'vinegar',
  醋: 'vinegar',
  香醋: 'vinegar',
  陈醋: 'vinegar',
  黄瓜: 'cucumber',
  胡萝卜: 'carrot',
  土豆: 'potato',
  茄子: 'eggplant',
  洋葱: 'onion',
  西兰花: 'broccoli',
  南瓜: 'pumpkin',
  菠菜: 'spinach',
  韭菜: 'leek',
  西葫芦: 'zucchini',
  包菜: 'cabbage',
  卷心菜: 'cabbage',
  圆白菜: 'cabbage',
  豆腐: 'tofu',
  北豆腐: 'tofu',
  老豆腐: 'tofu',
  嫩豆腐: 'soft-tofu',
  猪肉: 'pork',
  瘦肉: 'pork',
  里脊肉: 'pork',
  猪瘦肉: 'pork',
  牛肉: 'beef',
  青椒: 'pepper',
  尖椒: 'pepper',
  木耳: 'wood-ear',
  干木耳: 'wood-ear',
  干辣椒: 'chili',
  紫菜: 'seaweed',
  金针菇: 'enoki',
  白萝卜: 'radish',
  小米: 'millet',
  大米: 'rice',
  冷饭: 'cooked-rice',
  剩饭: 'cooked-rice',
  米饭: 'cooked-rice',
  火腿: 'ham',
  火腿肠: 'ham',
  香油: 'sesame-oil',
  牛奶: 'milk',
  燕麦: 'oats',
  燕麦片: 'oats',
  挂面: 'noodles',
  面条: 'noodles',
  干面条: 'noodles',
  玉米: 'corn',
  淀粉: 'starch',
  玉米淀粉: 'starch',
  香菜: 'cilantro',
  生粉: 'starch',
  豆腐干: 'dried-tofu',
  香干: 'dried-tofu',
  毛豆: 'edamame',
  豆角: 'beans',
  四季豆: 'beans',
  芹菜: 'celery',
  香菇: 'mushroom',
  花生: 'peanut',
  豆瓣酱: 'bean-paste',
};
const seasonings = new Set([
  'oil',
  'salt',
  'sugar',
  'soy',
  'dark-soy',
  'oyster',
  'vinegar',
  'sesame-oil',
  'starch',
  'chili',
]);
const clean = (s) =>
  s
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/`/g, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .trim();
const output = [];
const skipped = [];
const entries = tree.tree
  .filter((t) =>
    /^dishes\/(vegetable_dish|meat_dish|staple|soup|breakfast|aquatic)\/.+\.md$/.test(t.path),
  )
  .sort((a, b) => a.path.localeCompare(b.path, 'zh-CN'));
const nameCounts = new Map();
for (const entry of entries) {
  const name = entry.path.split('/').at(-1).slice(0, -3);
  nameCounts.set(name, (nameCounts.get(name) || 0) + 1);
}
async function download(entry) {
  const name = entry.path.split('/').at(-1).slice(0, -3);
  let response;
  for (let attempt = 0; attempt < 3; attempt++) {
    response = await fetch(
      `https://raw.githubusercontent.com/Anduin2017/HowToCook/${revision}/${entry.path}`,
    );
    if (response.ok) break;
  }
  if (!response.ok) throw Error(`Download ${entry.path}: ${response.status}`);
  const text = await response.text();
  const sections = text.split(/^##\s+/m);
  const required = sections.find((s) => /^(必备原料|原料|食材|材料)/.test(s)) || '';
  const operation = sections.find((s) => /^(操作|制作步骤|制作过程|做法)/.test(s)) || '';
  const calculation = sections.find((s) => s.startsWith('计算')) || '';
  const ingredients = required
    .split('\n')
    .filter((l) => /^\s*[-*+]\s+/.test(l))
    .map((line) => {
      const label = clean(line.replace(/^\s*[-*+]\s+/, ''));
      const optional =
        /可选|备选|任选/.test(label) ||
        calculation.split('\n').some((l) => l.includes(label) && /可选|备选/.test(l));
      const base = label
        .replace(/[（(].*$/, '')
        .replace(/[：:].*$/, '')
        .replace(/\s*[\d０-９].*$/, '')
        .replace(/(?:适量|少许|若干|足量).*$/, '')
        .replace(/\s+/g, '')
        .trim();
      const ingredientId = base === '干木耳' ? null : aliases[base] || standardNames[base] || null;
      const kind =
        /锅|碗|刀|筷|勺|筛|灶|电磁炉|烤箱|微波炉/.test(base) && !ingredientId
          ? 'tool'
          : seasonings.has(ingredientId) ||
              /胡椒|辣椒粉|孜然|料酒|酱|醋|糖|盐|油|鸡精|味精|花椒|八角|桂皮|五香|调味|水$/.test(
                base,
              )
            ? 'seasoning'
            : 'food';
      return { name: base || label, original: label, ingredientId, optional, kind };
    });
  const steps = [];
  for (const line of operation.split('\n').slice(1)) {
    const text = clean(line.replace(/^\s*(?:\d+[.、)]|[-*])\s*/, ''));
    if (!text) continue;
    if (/^(?:\d+[.、)]|[-*])\s/.test(line) || !steps.length) steps.push(text);
    else steps[steps.length - 1] += '\n' + text;
  }
  if (!ingredients.length || !steps.length) {
    skipped.push({
      path: entry.path,
      reason: '原文缺少可完整提取的食材或操作段落；未编造内容补齐',
    });
    return;
  }
  const item = {
    id: `howtocook:${nameCounts.get(name) > 1 && !wanted.includes(name) ? entry.path.slice(7, -3) : name}`,
    name,
    category: entry.path.includes('/staple/')
      ? '主食'
      : entry.path.includes('/soup/')
        ? '汤羹'
        : entry.path.includes('/meat_dish/')
          ? '荤菜'
          : entry.path.includes('/breakfast/')
            ? '早餐'
            : entry.path.includes('/aquatic/')
              ? '水产'
              : '素菜',
    ingredients,
    steps,
    amountReference: calculation.split('\n').slice(1).map(clean).filter(Boolean),
    source: {
      name: 'HowToCook',
      author: 'HowToCook 社区贡献者',
      url: `https://github.com/Anduin2017/HowToCook/blob/${revision}/${entry.path}`,
      revision,
      license: 'Unlicense',
      retrievedAt: new Date().toISOString().slice(0, 10),
    },
    searchTags: [],
  };
  const valid = sourceRecipeSchema.safeParse(item);
  if (!valid.success) {
    skipped.push({
      path: entry.path,
      reason: valid.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
    });
    return;
  }
  output.push(valid.data);
}
let cursor = 0;
await Promise.all(
  Array.from({ length: 6 }, async () => {
    while (cursor < entries.length) {
      const entry = entries[cursor++];
      await download(entry);
    }
  }),
);
output.sort((a, b) => a.id.localeCompare(b.id, 'zh-CN'));
if (new Set(output.map((r) => r.id)).size !== output.length)
  throw Error('Source recipe IDs must be unique');
for (const name of wanted)
  if (!output.some((r) => r.id === `howtocook:${name}`))
    throw Error(`Previously shipped recipe missing: ${name}`);
await mkdir('src/data', { recursive: true });
await writeFile('src/data/source-recipes.json', JSON.stringify(output, null, 2) + '\n');
await writeFile(
  'src/data/source-import-report.json',
  JSON.stringify(
    {
      revision,
      imported: output.length,
      considered: entries.length,
      skipped: skipped.sort((a, b) => a.path.localeCompare(b.path)),
    },
    null,
    2,
  ) + '\n',
);
console.log(`Imported ${output.length} source recipes at ${revision}`);
console.log(
  `Skipped ${skipped.length} entries with incomplete or invalid source structure (see source-import-report.json).`,
);
