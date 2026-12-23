import { test, expect, selectRoughIngredient } from './fixtures';
test('粗略六人四菜可整套保存和备份，不会显示两道菜', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto('./');
  for (const name of ['鸡胸肉', '鸡蛋', '生菜', '青椒', '土豆', '番茄', '北豆腐', '西兰花'])
    await selectRoughIngredient(page, name);
  await page.getByRole('button', { name: '6 人', exact: true }).click();
  await page.getByRole('button', { name: '用这些食材搭配一餐' }).click();
  await expect(page.locator('.rough-meal-card')).toHaveCount(3);
  const card = page.locator('.rough-meal-card').first();
  await expect(card).toContainText('6 人 / 4 道菜');
  await expect(card.locator('.rough-meal-dishes li')).toHaveCount(4);
  await card.getByRole('button', { name: '收藏整餐', exact: true }).click();
  await card.getByRole('button', { name: '就吃这套' }).click();
  await expect(page.locator('.rough-menu-recipe')).toHaveCount(4);
  await page.reload();
  await expect(page.locator('.rough-menu-recipe')).toHaveCount(4);
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    .toBe(true);
});
test('六人默认四菜加主食，时间不足不降成两菜，可主动调整菜数', async ({ page }) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 360, height: 900 });
  await page.goto('./');
  await page.getByRole('button', { name: /^精细菜谱/ }).click();
  await page.getByRole('button', { name: /先用演示食材试试看/ }).click();
  await page.getByRole('button', { name: '6 人', exact: true }).click();
  await expect(page.getByText('6 人默认安排 4 道菜', { exact: false })).toBeVisible();
  const calories = page.getByRole('group', { name: '每人一餐热量 千卡' });
  await calories.getByRole('button', { name: '不限', exact: true }).click();
  await page.getByRole('button', { name: '60 分钟', exact: true }).click();
  await page.getByRole('button', { name: '推荐今天的菜单', exact: true }).click();
  await expect(page.locator('.fine-empty')).toBeVisible({ timeout: 45000 });
  await expect(page.locator('.fine-size-label')).toHaveText('6 人份 · 4 道菜 + 主食');
  await expect(page.locator('.fine-empty')).toContainText('不会自动缩减成两道菜');
  await page.getByRole('button', { name: '4 道菜', exact: true }).click();
  await page.getByRole('button', { name: '2 道菜', exact: true }).click();
  await expect(page.getByText('条件或库存已修改，请重新推荐。')).toBeVisible();
  await page.getByRole('button', { name: '按最新条件重新推荐' }).click();
  await expect(page.locator('.fine-empty')).toBeVisible({ timeout: 45000 });
  await expect(page.locator('.fine-size-label')).toHaveText('6 人份 · 2 道菜 + 主食');
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    .toBe(true);
});
