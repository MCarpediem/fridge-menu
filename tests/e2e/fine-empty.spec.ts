import { test, expect } from './fixtures';
test('精细五食材缺口明确，旧结论失效，并可带库存直接粗略搭配整餐', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto('./');
  await page.getByRole('button', { name: /^精细菜谱/ }).click();
  for (const name of ['鸡胸肉', '生菜', '青椒', '土豆', '自定义秋葵']) {
    await page
      .getByRole('button', { name: '添加我的食材', exact: true })
      .or(page.getByRole('button', { name: '再添一种食材', exact: true }))
      .click();
    const modal = page.getByRole('dialog');
    await modal.getByPlaceholder('搜索名称或别名，如番茄、马铃薯').fill(name);
    const choice = modal
      .locator('.ingredient-suggestions')
      .getByRole('button', { name: new RegExp(name) });
    if (await choice.count()) await choice.first().click();
    await modal.getByRole('button', { name: '加入我的食材' }).click();
    await expect(modal).not.toBeVisible();
  }
  await page.getByRole('button', { name: '推荐今天的菜单', exact: true }).click();
  const diagnostic = page.locator('.fine-empty');
  await expect(diagnostic).toContainText('同时核对整餐用量');
  await expect(diagnostic.locator('.fine-gap-example')).toContainText('还缺主食材');
  await expect(diagnostic.locator('.fine-gap-example')).toContainText('未录入或数量不足的调料');
  await expect(diagnostic).toContainText('自定义秋葵');
  await diagnostic.getByRole('button', { name: '确认家里已有的调料' }).click();
  const pantry = page.getByRole('dialog');
  await pantry.getByText('食用油', { exact: true }).click();
  await pantry.getByRole('button', { name: '应用调料确认' }).click();
  await expect(page.getByRole('heading', { name: '条件已修改，等待重新计算' })).toBeVisible();
  await expect(page.locator('.fine-empty')).toHaveCount(0);
  await page.getByRole('button', { name: '按最新条件重新推荐' }).click();
  await expect(page.locator('.fine-empty')).toBeVisible();
  await page.getByRole('button', { name: '用这份库存粗略搭配' }).click();
  await expect(page.getByRole('button', { name: /^粗略菜谱/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.locator('.rough-meal-card')).toHaveCount(3);
  await expect(page.getByText('已选 5 种')).toBeVisible();
  await expect(page.locator('.rough-meal-card').first()).toContainText('凉拌鸡丝');
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    .toBe(true);
  await page.getByRole('button', { name: /^精细菜谱/ }).click();
  await expect(page.getByText('种食材，等着变好吃')).toBeVisible();
  await page.getByRole('button', { name: '推荐今天的菜单', exact: true }).click();
  await expect(page.locator('.fine-empty')).toBeVisible();
});
