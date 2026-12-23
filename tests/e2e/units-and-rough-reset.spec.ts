import { test, expect } from './fixtures';

test('单位按钮替代原生下拉，个数以半个增减，克数仍可精确录入', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 900 });
  await page.goto('./');
  await page.getByRole('button', { name: /^精细菜谱/ }).click();
  await page.getByRole('button', { name: '添加我的食材', exact: true }).click();
  const editor = page.getByRole('dialog', { name: '给冰箱添点食材', exact: true });
  await editor.getByRole('button', { name: '鸡蛋', exact: true }).click();
  await expect(editor.getByRole('combobox', { name: '单位' })).toHaveCount(0);
  await editor.getByRole('radio', { name: '个 按数量', exact: true }).click();
  const amount = editor.getByLabel('数量', { exact: true });
  await expect(amount).toHaveAttribute('step', '0.5');
  for (const value of ['0.5', '1', '1.5']) {
    await editor.getByRole('button', { name: '增加数量', exact: true }).click();
    await expect(amount).toHaveValue(value);
  }
  await editor.getByRole('button', { name: '减少数量', exact: true }).click();
  await expect(amount).toHaveValue('1');
  await amount.press('ArrowUp');
  await expect(amount).toHaveValue('1.5');
  await expect(editor).toContainText('本次数量约 75 克');
  await expect
    .poll(() =>
      editor
        .locator('.unit-options small')
        .evaluateAll((labels) => labels.every((label) => label.scrollWidth <= label.clientWidth)),
    )
    .toBe(true);
  await page.screenshot({ path: 'artifacts/unit-controls-mobile.png' });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.screenshot({ path: 'artifacts/unit-controls-desktop.png' });
  await editor.getByRole('radio', { name: '克 按重量', exact: true }).click();
  await expect(amount).toHaveAttribute('step', '0.1');
  await amount.fill('100.1');
  await editor.getByRole('button', { name: '增加数量', exact: true }).click();
  await expect(amount).toHaveValue('100.2');
  await editor.getByRole('radio', { name: '个 按数量', exact: true }).click();
  await amount.fill('0');
  await expect(editor.getByRole('button', { name: '减少数量', exact: true })).toBeDisabled();
  await editor.getByRole('button', { name: '增加数量', exact: true }).click();
  await editor.getByRole('button', { name: '加入我的食材', exact: true }).click();
  await page.goto('./#/inventory');
  await expect(page.locator('.ingredient-card strong')).toHaveText('25 克');
});

test('粗略重置清单和旧搭配，可撤销、刷新保存，保留常选次数与精细库存', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: '番茄', exact: true }).click();
  await page.getByRole('button', { name: '鸡蛋', exact: true }).click();
  await page.getByRole('button', { name: '用这些食材搭配一餐', exact: true }).click();
  await expect(page.locator('.rough-meal-card').first()).toBeVisible();
  const before = await (await page.request.get('/api/state')).json();
  await page.getByRole('button', { name: '重置食材', exact: true }).click();
  await expect(page.getByText('已选 0 种', { exact: true })).toBeVisible();
  await expect(page.locator('.rough-meal-card')).toHaveCount(0);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const cleared = await (await page.request.get('/api/state')).json();
  expect(cleared.backup.roughIngredients).toEqual([]);
  expect(cleared.backup.ingredientUsage).toEqual(before.backup.ingredientUsage);
  expect(cleared.backup.inventoryLots).toEqual(before.backup.inventoryLots);
  await page.getByRole('button', { name: '撤销', exact: true }).click();
  await expect(page.getByText('已选 2 种', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '重置食材', exact: true }).click();
  await page.getByRole('button', { name: '土豆', exact: true }).click();
  await expect(page.getByRole('button', { name: '撤销', exact: true })).toHaveCount(0);
  await expect(page.getByText('已选 1 种', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '重置食材', exact: true }).click();
  await page.reload();
  await expect(page.getByText('已选 0 种', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '重置食材', exact: true })).toBeDisabled();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    .toBe(true);
});
