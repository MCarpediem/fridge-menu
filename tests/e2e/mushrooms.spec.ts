import { test, expect } from './fixtures';
test('粗略首页显示常见菌菇分组，选择与刷新保留，搜索蘑菇可筛选', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto('./');
  await page.getByRole('button', { name: '更多菌菇', exact: true }).click();
  const group = page.getByRole('dialog');
  for (const name of ['平菇', '杏鲍菇', '蟹味菇', '白玉菇', '海鲜菇'])
    await expect(group.getByRole('button', { name, exact: true })).toBeVisible();
  await group.getByRole('button', { name: '杏鲍菇', exact: true }).click();
  await group.getByRole('button', { name: '选好了', exact: true }).click();
  await expect(page.getByText('已选 1 种')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: '杏鲍菇', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.getByLabel('搜索粗略食材').fill('蘑菇');
  await expect(page.getByRole('button', { name: '平菇', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '干香菇', exact: true })).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    .toBe(true);
});
test('精细库存录入杏鲍菇和干香菇为不同标准项并显示未知热量', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: /^精细菜谱/ }).click();
  for (const name of ['杏鲍菇', '干香菇']) {
    await page
      .getByRole('button', { name: '添加我的食材', exact: true })
      .or(page.getByRole('button', { name: '再添一种食材', exact: true }))
      .click();
    const modal = page.getByRole('dialog');
    await modal.getByRole('button', { name: '更多菌菇', exact: true }).click();
    await page
      .getByRole('dialog', { name: '选择菌菇', exact: true })
      .getByRole('button', { name, exact: true })
      .click();
    await expect(modal).toContainText('暂未收录热量数据');
    await modal.getByLabel('数量', { exact: true }).fill('200');
    await modal.getByRole('button', { name: '加入我的食材' }).click();
    await expect(modal).not.toBeVisible();
  }
  await page.goto('./#/inventory');
  await expect(page.getByRole('heading', { name: '杏鲍菇', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: '干香菇', exact: true })).toBeVisible();
});
