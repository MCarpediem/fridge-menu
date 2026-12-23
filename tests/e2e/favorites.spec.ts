import { test, expect } from './fixtures';

test('精细模式在菜谱库收藏后立即可见，切换和刷新不隐藏，连续点击只保存一次', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: /^精细菜谱/ }).click();
  await expect(page.getByRole('button', { name: /^精细菜谱/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.goto('./#/recipes');
  const card = page.locator('.source-card').first();
  const name = await card.locator('h3').innerText();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let calls = 0;
  await page.route('**/api/command', async (route) => {
    if (route.request().postDataJSON().command === 'favoriteSourceRecipe') {
      calls++;
      await gate;
    }
    await route.continue();
  });
  const heart = card.getByRole('button', { name: '收藏菜谱', exact: true });
  await heart.click();
  await expect(heart).toBeDisabled();
  await heart.dispatchEvent('click');
  release();
  await expect(card.getByRole('button', { name: '取消收藏菜谱', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  expect(calls).toBe(1);
  await page.goto('./#/favorites');
  await expect(page.locator('.saved-card h3')).toHaveText(name);
  await expect(page.getByRole('button', { name: '收藏菜谱与整餐 1', exact: true })).toBeVisible();
  await page.getByRole('button', { name: /^粗略菜谱/ }).click();
  await expect(page.locator('.saved-card h3')).toHaveText(name);
  await page.reload();
  await expect(page.locator('.saved-card h3')).toHaveText(name);
  await page.locator('.saved-card').getByRole('link', { name: '查看这道菜', exact: false }).click();
  await expect(page.getByRole('button', { name: '取消收藏菜谱', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.getByRole('button', { name: '取消收藏菜谱', exact: true }).click();
  await expect(page.getByRole('button', { name: '收藏菜谱', exact: true })).toHaveAttribute(
    'aria-pressed',
    'false',
  );
  await page.goto('./#/favorites');
  await expect(page.locator('.saved-card')).toHaveCount(0);
});

test('粗略整餐和精细搭配统一显示，可取消、重新使用及查看全部历史', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: /^精细菜谱/ }).click();
  await page.getByRole('button', { name: /先用演示食材试试看/ }).click();
  await page.getByRole('button', { name: '推荐今天的菜单', exact: true }).click();
  const fine = page.locator('.menu-card').first();
  await fine.getByRole('button', { name: '收藏菜单', exact: true }).click();
  await expect(fine.getByRole('button', { name: '取消收藏', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.getByRole('button', { name: /^粗略菜谱/ }).click();
  for (const name of ['番茄', '鸡蛋'])
    await page.getByRole('button', { name, exact: true }).click();
  await page.getByRole('button', { name: '用这些食材搭配一餐', exact: true }).click();
  const rough = page.locator('.rough-meal-card').first();
  await rough.getByRole('button', { name: '收藏整餐', exact: true }).click();
  await expect(rough.getByRole('button', { name: '取消收藏整餐', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await rough.getByRole('button', { name: '就吃这套', exact: true }).click();
  await expect(page).toHaveURL(/#\/rough-plans\//);
  await page.goto('./#/favorites');
  await expect(page.locator('.saved-card')).toHaveCount(2);
  await page.getByRole('button', { name: /^精细菜谱/ }).click();
  await expect(page.locator('.saved-card')).toHaveCount(2);
  await page.reload();
  const fineSaved = page.locator('.saved-card').filter({ hasText: '精细搭配' });
  await fineSaved.getByRole('button', { name: '重新使用', exact: true }).click();
  await expect(page).toHaveURL(/#\/plans\//);
  await page.goto('./#/favorites');
  await page.getByRole('button', { name: /^最近做饭/ }).click();
  await expect(page.locator('.history-card')).toHaveCount(2);
  await page.getByRole('button', { name: /^收藏菜谱与整餐/ }).click();
  await page
    .locator('.saved-card')
    .filter({ hasText: '精细搭配' })
    .getByRole('button', { name: '取消收藏', exact: true })
    .click();
  await expect(page.locator('.saved-card')).toHaveCount(1);
});

test('收藏请求失败保留未收藏状态，精简说明后仍可查看原文来源', async ({ page }) => {
  await page.goto('./#/recipes');
  await expect(page.getByText('不将开源出处视为项目营养审核', { exact: false })).toHaveCount(0);
  const card = page.locator('.source-card').first();
  await page.route('**/api/command', async (route) => {
    if (route.request().postDataJSON().command === 'favoriteSourceRecipe')
      await route.fulfill({ status: 503, json: { error: '测试：收藏保存失败' } });
    else await route.continue();
  });
  await card.getByRole('button', { name: '收藏菜谱', exact: true }).click();
  await expect(page.getByText('测试：收藏保存失败', { exact: true }).first()).toBeVisible();
  await expect(card.getByRole('button', { name: '收藏菜谱', exact: true })).toBeEnabled();
  await expect(card.getByRole('button', { name: '收藏菜谱', exact: true })).toHaveAttribute(
    'aria-pressed',
    'false',
  );
  await card.getByRole('button', { name: '查看具体做法', exact: true }).click();
  await expect(page.getByRole('link', { name: '查看固定版本原文', exact: true })).toBeVisible();
  await page.goto('./#/favorites');
  await expect(page.locator('.saved-card')).toHaveCount(0);
  await page.goto('./#/settings');
  await expect(page.getByText('正式营养发布校验会阻止', { exact: false })).toHaveCount(0);
});
