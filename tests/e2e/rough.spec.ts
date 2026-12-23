import { test, expect, selectRoughIngredient } from './fixtures';
test('截图五样食材返回整餐覆盖而非一排蛋菜，旧结果失效并可整套餐备份', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto('./');
  for (const name of ['鸡胸肉', '鸡蛋', '生菜', '青椒', '土豆'])
    await selectRoughIngredient(page, name);
  await expect(page.getByText('已选 5 种')).toBeVisible();
  await page.getByRole('button', { name: '用这些食材搭配一餐' }).click();
  await expect(page.locator('.rough-meal-card')).toHaveCount(3);
  const first = page.locator('.rough-meal-card').first();
  await expect(first).toContainText('用到 3 / 5 种已选食材');
  await expect(first).toContainText('凉拌鸡丝');
  await expect(first).toContainText('本套没用到');
  await expect(first.locator('.rough-meal-dishes li')).toHaveCount(3);
  await expect(page.locator('.rough-results .source-card')).toHaveCount(0);
  await first.getByRole('button', { name: '收藏整餐', exact: true }).click();
  await first.getByRole('button', { name: '查看整餐做法' }).click();
  const modal = page.getByRole('dialog');
  await expect(modal.locator('.rough-menu-recipe')).toHaveCount(3);
  await expect(modal).toContainText('这一餐用到哪些食材');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: '修改食材清单 ↑' }).click();
  await page.getByRole('button', { name: '移除生菜', exact: true }).click();
  await expect(page.getByText('食材清单已修改，请重新搭配一餐。')).toBeVisible();
  await expect(first.getByRole('button', { name: '就吃这套' })).toBeDisabled();
  await page.getByRole('button', { name: '用这些食材搭配一餐' }).click();
  await page.locator('.rough-meal-card').first().getByRole('button', { name: '就吃这套' }).click();
  await expect(page.locator('.rough-menu-recipe')).toHaveCount(3);
  await page.reload();
  await expect(page.locator('.rough-menu-recipe')).toHaveCount(3);
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    .toBe(true);
  await page.goto('./#/favorites');
  await expect(page.locator('.saved-card')).toContainText('整餐搭配');
  await page.locator('.saved-card').getByRole('button', { name: '查看整餐做法' }).click();
  await expect(page.getByRole('dialog').locator('.rough-menu-recipe')).toHaveCount(3);
  await page.keyboard.press('Escape');
  await page.goto('./#/settings');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: '导出全部数据（JSON）' }).click();
  const path = await (await download).path();
  await page.getByLabel('导入备份文件').setInputFiles(path!);
  await page.getByRole('button', { name: '确认替换并导入' }).click();
  await page.goto('./#/favorites');
  await expect(page.locator('.saved-card')).toContainText('凉拌鸡丝');
});
test('手机点击找菜谱立即提示并跳到结果，重复点击也可看到结果', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto('./');
  await page.getByRole('button', { name: '用这些食材搭配一餐' }).click();
  await expect(page.getByText('先点选几样食材，再帮你搭配一顿饭。')).toBeVisible();
  await expect(page.getByLabel('搜索粗略食材')).toBeFocused();
  await page.getByRole('button', { name: '番茄', exact: true }).click();
  await page.getByRole('button', { name: '鸡蛋', exact: true }).click();
  await page.getByRole('button', { name: '用这些食材搭配一餐' }).click();
  const heading = page.getByRole('heading', { name: '把几样食材，搭成一顿饭', exact: true });
  await expect(heading).toBeFocused();
  await expect(heading).toBeInViewport();
  await expect(page.locator('#recipe-search-feedback')).toContainText('已搭配');
  await expect(page.locator('.rough-result-summary')).toContainText('一餐搭配');
  await page.getByRole('button', { name: '修改食材清单 ↑' }).click();
  await page.getByRole('button', { name: '用这些食材搭配一餐' }).click();
  await expect(heading).toBeFocused();
  await expect(heading).toBeInViewport();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    .toBe(true);
  await page.getByRole('button', { name: '换一组整餐搭配' }).click();
  await expect(heading).toBeFocused();
});
test('无匹配时有明确结果反馈，扩充后的水产与荤菜可检索', async ({ page }) => {
  await page.goto('./');
  await page.getByLabel('其他粗略食材').fill('测试专用不存在食材');
  await page.getByRole('button', { name: '加入', exact: true }).click();
  await expect(page.getByText('已选 1 种')).toBeVisible();
  await page.getByRole('button', { name: '用这些食材搭配一餐' }).click();
  await expect(page.getByRole('heading', { name: '把几样食材，搭成一顿饭' })).toBeInViewport();
  await expect(page.locator('#recipe-search-feedback')).toContainText('暂时无法');
  await page.goto('./#/recipes');
  await page.getByRole('button', { name: '水产', exact: true }).click();
  await page.getByLabel('搜索有出处的菜谱').fill('清蒸鲈鱼');
  await expect(page.getByRole('heading', { name: '清蒸鲈鱼', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '荤菜', exact: true }).click();
  await page.getByLabel('搜索有出处的菜谱').fill('可乐鸡翅');
  await expect(page.getByRole('heading', { name: '可乐鸡翅', exact: true })).toBeVisible();
});
test('拾味默认粗略模式只需食材名称，可收藏有出处菜谱并记录做饭', async ({ page, context }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('./');
  await expect(page).toHaveTitle(/拾味/);
  await expect(page.getByRole('button', { name: /^粗略菜谱/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.getByRole('spinbutton')).toHaveCount(0);
  await expect(page.getByText('每人一餐热量', { exact: false })).toHaveCount(0);
  await page.getByRole('button', { name: '番茄', exact: true }).click();
  await page.getByRole('button', { name: '鸡蛋', exact: true }).click();
  await expect(page.getByText('已选 2 种')).toBeVisible();
  await page.getByRole('button', { name: '用这些食材搭配一餐' }).click();
  const card = page.locator('.rough-meal-card').first();
  await expect(card).toContainText('用到 2 / 2 种已选食材');
  await expect(card).toContainText('另核对调料');
  const names = await card.locator('.rough-meal-dishes h4').allTextContents();
  await card.getByRole('button', { name: '查看整餐做法' }).click();
  const modal = page.getByRole('dialog');
  await expect(modal).toContainText('HowToCook');
  await expect(modal.getByRole('link', { name: '查看固定版本原文' })).toHaveCount(names.length);
  await page.keyboard.press('Escape');
  await card.getByRole('button', { name: '收藏整餐', exact: true }).click();
  await expect(card.getByRole('button', { name: '取消收藏整餐' })).toBeVisible();
  await card.getByRole('button', { name: '就吃这套' }).click();
  await expect(page).toHaveURL(/#\/rough-plans\//);
  await page.reload();
  await expect(page.getByText('这份计划已保存', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: '做完了，记下这一餐' }).click();
  await expect(page.getByText('这一餐已记录', { exact: false })).toBeVisible();
  await page.goto('./#/favorites');
  for (const name of names) await expect(page.locator('.saved-card').first()).toContainText(name);
  expect(errors).toEqual([]);
});
test('粗略食材与精细库存各自保存，切换、刷新和窄屏正常', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto('./');
  await page.getByRole('button', { name: '番茄', exact: true }).click();
  await expect(page.getByText('已选 1 种')).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    .toBe(true);
  await page.getByRole('button', { name: /^精细菜谱/ }).click();
  await expect(page.getByText('每人一餐热量', { exact: false })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: /^精细菜谱/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.getByRole('button', { name: /^粗略菜谱/ }).click();
  await expect(page.getByText('已选 1 种')).toBeVisible();
  await page.goto('./#/inventory');
  await expect(page.getByRole('spinbutton')).toHaveCount(0);
  await expect(page.getByText('已选 1 种')).toBeVisible();
  await page.goto('./#/settings');
  await expect(page.getByRole('spinbutton')).toHaveCount(0);
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    .toBe(true);
});
test('菜谱库按别名检索固定做法，深链刷新可查看来源', async ({ page }) => {
  await page.goto('./#/recipes');
  await page.getByLabel('搜索有出处的菜谱').fill('番茄 鸡蛋');
  const card = page
    .locator('.source-card')
    .filter({ has: page.getByRole('heading', { name: '西红柿炒鸡蛋', exact: true }) });
  await card.getByRole('button', { name: '查看具体做法' }).click();
  await page.reload();
  await expect(page.getByRole('heading', { name: '西红柿炒鸡蛋', exact: true })).toBeVisible();
  await expect(page.getByText('照着原文，一步一步做')).toBeVisible();
  await expect(page.getByRole('spinbutton')).toHaveCount(0);
});
