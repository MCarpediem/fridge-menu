import { test, expect } from './fixtures';
test('豆角搜索与精细录入可选具体种类，不再默默保存成自定义名称', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto('./');
  await page.getByLabel('搜索粗略食材').fill('豆角');
  await expect(
    page.locator('.rough-ingredient-options').getByRole('button', { name: '四季豆', exact: true }),
  ).toBeVisible();
  await expect(
    page
      .locator('.rough-ingredient-options')
      .getByRole('button', { name: '长豆角（豇豆）', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: /^精细菜谱/ }).click();
  await page.getByRole('button', { name: '添加我的食材', exact: true }).click();
  const modal = page.getByRole('dialog');
  await modal.getByPlaceholder('搜索名称或别名，如番茄、马铃薯').fill('豆角');
  await modal.getByRole('button', { name: '加入我的食材' }).click();
  await expect(modal.getByRole('alert')).toContainText('请选择具体种类');
  await modal.getByRole('button', { name: /^四季豆/ }).click();
  await modal.getByLabel('数量', { exact: true }).fill('500');
  await modal.getByRole('button', { name: '加入我的食材' }).click();
  await page.goto('./#/inventory');
  await expect(page.getByRole('heading', { name: '四季豆', exact: true })).toBeVisible();
  await expect(page.getByText('500 克').first()).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: '四季豆', exact: true })).toBeVisible();
});
test('咖喱缺口可换一套或直接不用咖喱，旧豆角库存可无损映射', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto('./');
  await page.getByRole('button', { name: /^精细菜谱/ }).click();
  for (const name of ['鸡胸肉', '生菜', '青椒', '土豆']) {
    await page
      .getByRole('button', { name: '添加我的食材', exact: true })
      .or(page.getByRole('button', { name: '再添一种食材', exact: true }))
      .click();
    const modal = page.getByRole('dialog');
    await modal.getByPlaceholder('搜索名称或别名，如番茄、马铃薯').fill(name);
    await modal
      .locator('.ingredient-suggestions')
      .getByRole('button', { name: new RegExp(name) })
      .first()
      .click();
    await modal.getByRole('button', { name: '加入我的食材' }).click();
    await expect(modal).not.toBeVisible();
  }
  for (const [index, quantity] of [500, null].entries()) {
    const current = await (await page.request.get('http://127.0.0.1:4173/api/state')).json();
    const response = await page.request.post('http://127.0.0.1:4173/api/command', {
      headers: { Origin: 'http://127.0.0.1:4173', 'X-Shiwei-Request': '1' },
      data: {
        command: 'saveLot',
        args: {
          value: {
            id: `legacy-bean-${index}`,
            ingredientId: null,
            customName: '豆角',
            quantityGrams: quantity,
            plannedUseDate: index === 0 ? '2099-01-01' : null,
            revision: 0,
          },
        },
        version: current.version,
        requestId: crypto.randomUUID(),
      },
    });
    expect(response.ok()).toBeTruthy();
  }
  await page.reload();
  await page.getByRole('button', { name: '推荐今天的菜单', exact: true }).click();
  const example = page.locator('.fine-gap-example');
  await expect(example.locator('h4')).toHaveText('咖喱鸡肉饭');
  await example.getByRole('button', { name: '换一套', exact: true }).click();
  await expect(example.locator('h4')).not.toHaveText('咖喱鸡肉饭');
  await example.getByRole('button', { name: '换一套', exact: true }).click();
  await example.getByRole('button', { name: '换一套', exact: true }).click();
  await expect(example.locator('h4')).toHaveText('咖喱鸡肉饭');
  await example.getByRole('button', { name: '不用咖喱', exact: true }).click();
  await expect(example).toBeVisible();
  await expect(example).not.toContainText('咖喱');
  await page.getByRole('button', { name: '识别豆角', exact: true }).click();
  const map = page.getByRole('dialog');
  await expect(map).toContainText('原数量');
  await map.getByRole('button', { name: '关联为四季豆', exact: true }).click();
  await expect(map).not.toBeVisible();
  await page.goto('./#/inventory');
  const card = page
    .locator('.ingredient-card')
    .filter({ has: page.getByRole('heading', { name: '四季豆', exact: true }) });
  await expect(card).toContainText('500 克');
  await expect(card).toContainText('未知数量');
  await expect(card).toContainText('2099-01-01');
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    .toBe(true);
});
