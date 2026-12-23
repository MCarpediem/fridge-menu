import { writeFile } from 'node:fs/promises';
import { selectableIngredients } from '../src/data/catalog';
import { rankedIngredientGroups } from '../src/domain/ingredient-groups';

const groups = rankedIngredientGroups({});
const visible = new Set(groups.flatMap((g) => g.items.map((i) => i.id)));
const lines = [
  '# 可选食材审校清单',
  '',
  `当前共 ${selectableIngredients.length} 个可选单项，分类浏览展示 ${visible.size} 项。其余为精细模式可搜索的通用调料，不展示调味配料分类。`,
  '',
  '分类、搜索、精细录入和排除项只读取已审核清单。来源菜谱中的组合句、品牌要求、厨具耗材和说明不自动成为选项。旧数据的 ID 保留用于读取历史，不重新展示为可选食材。',
  '',
  '同义词合为一个选择，历史常选计数合并排序。干鲜、生熟、不同品种与明确部位分别保留；泛称豆角、蘑菇等需选择具体种类。组合描述中的食品作为独立单项提供，选择一种不会自动勾选其他食物。',
  '',
];
for (const group of [
  ...groups,
  { name: '精细模式通用调料', items: selectableIngredients.filter((i) => !visible.has(i.id)) },
]) {
  lines.push(
    `## ${group.name}（${group.items.length} 项）`,
    '',
    '| 显示名称 | 可搜索别名 | ID |',
    '| --- | --- | --- |',
  );
  for (const item of group.items)
    lines.push(`| ${item.name} | ${item.aliases.join('、') || '—'} | ${item.id} |`);
  lines.push('');
}
lines.push(
  '此文件由 `node --import tsx scripts/write-ingredient-audit.ts` 从实际选项生成。`npm run validate:catalog` 检查可选名称、ID、具体食材准入和别名冲突，浏览器测试逐类检查实际按钮。',
  '',
);
await writeFile('食材审校清单.md', lines.join('\n'), 'utf8');
console.log(
  `已生成食材审校清单：${selectableIngredients.length} 个可选单项，${visible.size} 个分类展示项`,
);
