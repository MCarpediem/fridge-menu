import { test, expect } from './fixtures';

test('逐类检查全部可选项，没有组合、品牌、说明或重复名称', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 900 });
  await page.goto('./');
  const allNames: string[] = [];
  for (const category of ['蔬菜', '肉类', '菌菇', '海鲜水产', '蛋奶豆', '主食', '其他食材']) {
    await page.getByRole('button', { name: `更多${category}`, exact: true }).click();
    const dialog = page.getByRole('dialog');
    await expect(
      dialog.getByRole('heading', { name: `选择${category}`, exact: true }),
    ).toBeVisible();
    const names = await dialog
      .locator('.ingredient-category-options > button span')
      .allTextContents();
    expect(names.length).toBeGreaterThan(0);
    expect(new Set(names).size).toBe(names.length);
    for (const name of names) {
      expect(name, category).not.toMatch(
        /[、，,;；/]|或者|\bor\b|牌|配菜|菜码|材料|参见|厨房|保鲜膜|沸水锅|李大厨|闽星/,
      );
    }
    allNames.push(...names);
    if (category === '菌菇')
      await page.screenshot({ path: 'artifacts/audited-mushroom-choices.png' });
    if (category === '蛋奶豆') {
      await expect(dialog.getByRole('button', { name: '内酯豆腐', exact: true })).toHaveCount(1);
      await expect(dialog.getByRole('button', { name: '内脂豆腐', exact: true })).toHaveCount(0);
      for (const name of ['鸡蛋', '鸭蛋', '鹅蛋', '鹌鹑蛋'])
        await expect(dialog.getByRole('button', { name, exact: true })).toHaveCount(1);
    }
    if (category === '海鲜水产') {
      for (const name of ['昂刺鱼', '沙光鱼'])
        await expect(dialog.getByRole('button', { name, exact: true })).toHaveCount(1);
    }
    await dialog.getByRole('button', { name: '选好了', exact: true }).click();
  }
  expect(new Set(allNames).size).toBe(allNames.length);
  const search = page.getByLabel('搜索粗略食材');
  for (const query of ['李大厨', '菜码', '配菜', '葱，姜', '厨房纸', '煎蛋或太阳蛋']) {
    await search.fill(query);
    await expect(page.locator('.rough-ingredient-options button')).toHaveCount(0);
  }
  await search.fill('内脂豆腐');
  await expect(page.locator('.rough-ingredient-options button')).toHaveCount(1);
  await page
    .locator('.rough-ingredient-options')
    .getByRole('button', { name: '内酯豆腐', exact: true })
    .click();
  await expect(page.getByRole('button', { name: '移除内酯豆腐', exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: '移除内酯豆腐', exact: true })).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    .toBe(true);
});
