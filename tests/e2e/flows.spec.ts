import { test, expect } from './fixtures';
test.beforeEach(async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: /^精细菜谱/ }).click();
  await expect(page.getByRole('button', { name: /^精细菜谱/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});
test('跨标签库存变化会使当前推荐失效', async ({ page, context }) => {
  await page.goto('./');
  await page.getByRole('button', { name: /先用演示食材试试看/ }).click();
  await page.getByRole('button', { name: '推荐今天的菜单', exact: true }).click();
  await expect(page.locator('.menu-card')).toHaveCount(3);
  const other = await context.newPage();
  await other.goto('http://127.0.0.1:4173/fridge-menu/#/inventory');
  await other.getByRole('button', { name: '编辑', exact: true }).first().click();
  await other.getByRole('dialog').getByLabel('数量', { exact: true }).fill('999');
  await other.getByRole('button', { name: '保存修改' }).click();
  await expect(page.getByText('条件或库存已修改，请重新推荐。')).toBeVisible();
  await expect(
    page.locator('.menu-card').first().getByRole('button', { name: '就吃这套' }),
  ).toBeDisabled();
});
test('账号模式不依赖本机 IndexedDB 也可选择食材', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'indexedDB', {
      configurable: true,
      get() {
        throw new Error('test: storage denied');
      },
    });
  });
  await page.goto('./');
  await page.getByRole('button', { name: /^粗略菜谱/ }).click();
  await expect(page.getByRole('button', { name: '番茄', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '番茄', exact: true }).click();
  await page.getByRole('button', { name: '鸡蛋', exact: true }).click();
  await page.getByRole('button', { name: '用这些食材搭配一餐', exact: true }).click();
  await expect(page.locator('.rough-meal-card').first()).toBeVisible();
});
test('首次进入没有虚构库存；添加、编辑、刷新、手机布局', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('./');
  await expect(page.getByText('先看看家里有什么')).toBeVisible();
  await page.getByRole('button', { name: '添加我的食材', exact: true }).click();
  const modal = page.getByRole('dialog');
  await modal.getByPlaceholder('搜索名称或别名，如番茄、马铃薯').fill('马铃薯');
  await modal.getByRole('button', { name: /土豆/ }).click();
  await modal.getByLabel('数量', { exact: true }).fill('2');
  await modal.getByRole('radio', { name: '个 按数量', exact: true }).click();
  await expect(modal.getByText(/本次数量约 360 克/)).toBeVisible();
  await modal.getByRole('button', { name: '加入我的食材' }).click();
  await expect(modal).not.toBeVisible();
  await page.goto('./#/inventory');
  await expect(page.getByRole('heading', { name: '土豆', exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText('360 克').first()).toBeVisible();
  await page.getByRole('button', { name: '编辑', exact: true }).click();
  await page.getByRole('dialog').getByLabel('数量', { exact: true }).fill('300');
  await page.getByRole('button', { name: '保存修改' }).click();
  await expect(page.getByText('300 克').first()).toBeVisible();
  for (const width of [320, 360, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      .toBe(true);
  }
  expect(errors).toEqual([]);
});
test('推荐、换菜、收藏、计划、扣减与撤销，深链接刷新与离线', async ({ page, context }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('./');
  await page.getByRole('button', { name: /先用演示食材试试看/ }).click();
  await expect(page.getByText('种食材，等着变好吃')).toBeVisible();
  await page.getByRole('button', { name: '推荐今天的菜单', exact: true }).click();
  await expect(page.locator('.menu-card')).toHaveCount(3);
  await expect(
    page.locator('.menu-card').first().getByText('食材足够', { exact: false }),
  ).toBeVisible();
  await page
    .locator('.menu-card')
    .first()
    .getByRole('button', { name: '收藏菜单', exact: true })
    .click();
  await expect(
    page.locator('.menu-card').first().getByRole('button', { name: '取消收藏' }),
  ).toBeVisible();
  const first = page.locator('.menu-card').first();
  if (await first.getByRole('button', { name: '换一道', exact: true }).count())
    await first.getByRole('button', { name: '换一道', exact: true }).click();
  else await first.getByLabel('选择换掉的菜').selectOption({ index: 1 });
  await page
    .locator('.menu-card')
    .first()
    .getByRole('button', { name: '就吃这套', exact: true })
    .click();
  await expect(page).toHaveURL(/#\/plans\//);
  await page.reload();
  await expect(page.getByRole('button', { name: '做完了，确认实际用量' })).toBeVisible();
  await context.setOffline(true);
  await page.getByRole('button', { name: '做完了，确认实际用量' }).click();
  await page.getByRole('button', { name: '确认用量，完成这餐' }).click();
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('无法连接账号服务');
  await context.setOffline(false);
  await page.getByRole('button', { name: '确认用量，完成这餐' }).click();
  await expect(page.getByRole('button', { name: '撤销本次扣减' })).toBeVisible();
  await page.getByRole('button', { name: '撤销本次扣减' }).click();
  await page.getByRole('button', { name: '确认撤销', exact: true }).click();
  await expect(page.getByText('本次完成已撤销，消耗量已按操作记录恢复。')).toBeVisible();
  await context.setOffline(false);
  expect(errors).toEqual([]);
});
test('条件修改使旧推荐失效；备份导出、无效导入、恢复', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: /先用演示食材试试看/ }).click();
  await page.getByRole('button', { name: '推荐今天的菜单', exact: true }).click();
  await expect(page.locator('.menu-card')).toHaveCount(3);
  await page.getByRole('button', { name: '2 人', exact: true }).click();
  await expect(page.getByText('条件或库存已修改，请重新推荐。')).toBeVisible();
  await expect(
    page.locator('.menu-card').first().getByRole('button', { name: '就吃这套' }),
  ).toBeDisabled();
  await page.goto('./#/settings');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: '导出全部数据（JSON）' }).click(),
  ]);
  const path = await download.path();
  expect(path).toBeTruthy();
  await page.getByLabel('导入备份文件').setInputFiles({
    name: 'bad.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"formatVersion":99}'),
  });
  await expect(page.getByRole('status')).toContainText('原有数据未改变');
  await page.getByLabel('导入备份文件').setInputFiles(path!);
  await expect(page.getByRole('dialog')).toContainText('导入预览');
  await page.getByRole('button', { name: '确认替换并导入' }).click();
  await expect(page.getByRole('status')).toContainText('备份已恢复');
  await page.goto('./#/inventory');
  await expect(page.getByRole('heading', { name: '鸡蛋', exact: true })).toBeVisible();
});
test('首页和结果在 320px 无横向溢出，关闭弹窗恢复焦点', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto('./');
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    .toBe(true);
  await page.getByRole('button', { name: '添加我的食材', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).not.toBeVisible();
  await expect(page.getByRole('button', { name: '添加我的食材', exact: true })).toBeFocused();
  await page.getByRole('button', { name: /先用演示食材试试看/ }).click();
  await page.getByRole('button', { name: '推荐今天的菜单', exact: true }).click();
  await expect(page.locator('.menu-card')).toHaveCount(3);
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    .toBe(true);
});
