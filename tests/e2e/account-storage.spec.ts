import { test, expect } from './fixtures';
test('浏览器存储完全不可用时账号数据仍然跨刷新保留', async ({ page }) => {
  await page.addInitScript(() => {
    for (const key of ['indexedDB', 'localStorage', 'sessionStorage'])
      Object.defineProperty(window, key, {
        configurable: true,
        get() {
          throw Error('storage denied');
        },
      });
  });
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto('./');
  await page.getByRole('button', { name: '鸡蛋', exact: true }).click();
  await page.getByRole('button', { name: '番茄', exact: true }).click();
  await expect(page.getByText('已选 2 种')).toBeVisible();
  await page.reload();
  await expect(page.getByText('已选 2 种')).toBeVisible();
  await page.getByRole('button', { name: '用这些食材搭配一餐' }).click();
  const card = page.locator('.rough-meal-card').first();
  await card.getByRole('button', { name: '收藏整餐', exact: true }).click();
  await card.getByRole('button', { name: '就吃这套' }).click();
  await page.getByRole('button', { name: '做完了，记下这一餐' }).click();
  await expect(page.getByText('这一餐已记录', { exact: false })).toBeVisible();
  await page.reload();
  await expect(page.getByText('这一餐已记录', { exact: false })).toBeVisible();
  await page.goto('./#/settings');
  await expect(page.getByRole('heading', { name: '我的账号' })).toBeVisible();
  await expect(page.getByRole('heading', { name: '账号数据与备份' })).toBeVisible();
  await expect(page.getByText('临时模式', { exact: false })).toHaveCount(0);
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    .toBe(true);
});
