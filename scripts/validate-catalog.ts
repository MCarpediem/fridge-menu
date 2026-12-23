import {
  ingredients,
  recipes,
  nutritionSources,
  selectableIngredients,
  resolveIngredientName,
} from '../src/data/catalog';
import { isIngredientName } from '../src/data/ingredient-names';
import { recipeSchema } from '../src/data/schema';
import { ingredientClosure, scheduleRecipes } from '../src/domain/engine';
import { sourceRecipes } from '../src/domain/retrieval';
const errors: string[] = [];
const release = process.argv.includes('--release');
const ingredientIds = new Set(ingredients.map((i) => i.id));
const normalizedChoices = selectableIngredients.map((i) => i.name.replace(/\s/g, '').toLowerCase());
if (new Set(normalizedChoices).size !== selectableIngredients.length)
  errors.push('可选食材名称重复');
if (new Set(selectableIngredients.map((i) => i.id)).size !== selectableIngredients.length)
  errors.push('可选食材 ID 重复');
for (const i of selectableIngredients) {
  if (!isIngredientName(i.name)) errors.push(`${i.name} 不是单一具体食材`);
  if (!ingredientIds.has(i.id) || resolveIngredientName(i.name)?.id !== i.id)
    errors.push(`${i.name} 审校食材引用或别名冲突`);
}
if (new Set(sourceRecipes.map((r) => r.id)).size !== sourceRecipes.length)
  errors.push('来源菜谱 ID 重复');
for (const r of sourceRecipes) {
  if (!r.source.url.includes(`/blob/${r.source.revision}/`) || r.source.license !== 'Unlicense')
    errors.push(`${r.name} 来源版本或许可无效`);
  for (const i of r.ingredients)
    if (i.ingredientId && !ingredientIds.has(i.ingredientId))
      errors.push(`${r.name} 标准食材映射无效`);
}
if (ingredients.length < 80) errors.push('至少需要 80 项食材');
if (recipes.length < 60) errors.push('至少需要 60 道不同菜谱');
if (ingredientIds.size !== ingredients.length) errors.push('食材 ID 重复');
if (new Set(recipes.map((r) => r.id)).size !== recipes.length) errors.push('菜谱 ID 重复');
if (new Set(recipes.map((r) => r.name)).size !== recipes.length) errors.push('菜谱名称重复');
for (const i of ingredients) {
  if (i.kcalPer100g !== null && (!Number.isFinite(i.kcalPer100g) || i.kcalPer100g < 0))
    errors.push(`${i.name} 能量无效`);
  if (i.kcalPer100g !== null && !nutritionSources.some((s) => s.id === i.nutritionSourceId))
    errors.push(`${i.name} 来源缺失`);
  for (const id of i.containsIngredientIds)
    if (!ingredientIds.has(id) || ingredientClosure(id).has(i.id))
      errors.push(`${i.id} 复合关系循环或无效`);
  if (
    release &&
    i.kcalPer100g !== null &&
    !nutritionSources.find((s) => s.id === i.nutritionSourceId)?.verified
  )
    errors.push(`${i.name} 营养来源未核验`);
}
for (const r of recipes) {
  if (!recipeSchema.safeParse(r).success) errors.push(`${r.name} 结构无效`);
  if (r.minServings > r.baseServings || r.baseServings > r.maxServings)
    errors.push(`${r.name} 人数范围无效`);
  if (new Set(r.stages.map((s) => s.id)).size !== r.stages.length)
    errors.push(`${r.name} 阶段 ID 重复`);
  for (const item of r.ingredients)
    if (!ingredientIds.has(item.ingredientId)) errors.push(`${r.name} 食材引用无效`);
  for (const step of r.steps)
    if (!r.stages.some((s) => s.id === step.stageId)) errors.push(`${r.name} 步骤阶段引用无效`);
  for (const stage of r.stages)
    if (stage.resources.some((x) => x !== 'cook' && !r.requiredEquipment.includes(x)))
      errors.push(`${r.name} 设备资源未声明`);
  try {
    for (let n = r.minServings; n <= r.maxServings; n++) scheduleRecipes([r], n);
  } catch {
    errors.push(`${r.name} 阶段存在循环或引用无效`);
  }
  if (release && (r.reviewStatus !== 'reviewed' || !r.provenance.reviewedBy))
    errors.push(`${r.name} 未经人工审核`);
}
if (errors.length) {
  console.error(`${release ? '正式发布' : '开发内容'}校验失败：\n${errors.join('\n')}`);
  process.exit(1);
}
console.log(
  `内容结构校验通过：${sourceRecipes.length} 道来源菜谱，${selectableIngredients.length} 项可选食材（${ingredients.length} 项兼容登记），${recipes.length} 道精细开发配方。${release ? '正式内容审核通过。' : '精细配方与营养值仍待审核；正式发布请运行 npm run validate:release。'}`,
);
