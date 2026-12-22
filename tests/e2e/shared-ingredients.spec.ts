import { test, expect } from './fixtures';
test('粗略和精细搜索猪给出相同选项，猪里脊和来源名称都能记录重量', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto('./');
  await page.getByLabel('搜索粗略食材').fill('猪');
  const rough = await page.locator('.rough-ingredient-options button').allTextContents();
  expect(rough.some((n) => n.includes('猪里脊'))).toBe(true);
  await page.getByRole('button', { name: /^精细菜谱/ }).click();
  await page.getByRole('button', { name: '添加我的食材', exact: true }).click();
  const modal = page.getByRole('dialog');
  await modal.getByPlaceholder('搜索名称或别名，如番茄、马铃薯').fill('猪');
  await expect(modal.locator('.ingredient-suggestions button')).toHaveCount(rough.length);
  await modal.getByPlaceholder('搜索名称或别名，如番茄、马铃薯').fill('猪里脊');
  await modal
    .locator('.ingredient-suggestions')
    .getByRole('button', { name: /^猪里脊/ })
    .first()
    .click();
  await expect(modal).toContainText('可记录数量');
  await expect(modal.getByText('将保存为自定义食材', { exact: false })).toHaveCount(0);
  await modal.getByLabel('数量', { exact: true }).fill('350');
  await modal.getByRole('button', { name: '加入我的食材' }).click();
  await expect(modal).not.toBeVisible();
  await page.goto('./#/inventory');
  await expect(page.getByRole('heading', { name: '猪里脊', exact: true })).toBeVisible();
  await expect(page.getByText('350 克').first()).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: '猪里脊', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '添加食材', exact: true }).click();
  await page
    .getByRole('dialog')
    .getByPlaceholder('搜索名称或别名，如番茄、马铃薯')
    .fill('梅头猪肉');
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^梅头猪肉/ })
    .click();
  await page.getByRole('dialog').getByLabel('数量', { exact: true }).fill('200');
  await page.getByRole('dialog').getByRole('button', { name: '加入我的食材' }).click();
  await expect(page.getByRole('heading', { name: '梅头猪肉', exact: true })).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    .toBe(true);
});
