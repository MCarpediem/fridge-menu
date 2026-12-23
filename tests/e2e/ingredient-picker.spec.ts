import { test, expect } from './fixtures';

test('每个大类只显示一行，更多可选完整食材，个人常用排序随账号刷新恢复', async ({
  page,
  context,
}) => {
  await page.goto('./');
  await expect(page.locator('.ingredient-category')).toHaveCount(7);
  await expect(page.getByRole('button', { name: '更多调味配料', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: '更多其他食材', exact: true }).click();
  const otherFoods = page.getByRole('dialog');
  await expect(otherFoods.getByRole('button', { name: '核桃', exact: true })).toBeVisible();
  for (const name of ['厨房纸', '100°C 沸水锅（直径≥ 15cm）', '保鲜膜', '烤盘', '工具'])
    await expect(otherFoods.getByRole('button', { name, exact: true })).toHaveCount(0);
  await otherFoods.getByRole('button', { name: '选好了', exact: true }).click();
  await page.getByLabel('搜索粗略食材').fill('厨房纸');
  await expect(page.locator('.rough-ingredient-options button')).toHaveCount(0);
  await page.getByLabel('搜索粗略食材').fill('');
  for (const width of [1280, 360, 320]) {
    await page.setViewportSize({ width, height: 1000 });
    await expect
      .poll(() =>
        page.locator('.ingredient-preview').evaluateAll((rows) =>
          rows.every((row) => {
            const tops = [...row.querySelectorAll('button')].map(
              (button) => button.getBoundingClientRect().top,
            );
            return tops.length > 0 && Math.max(...tops) - Math.min(...tops) < 2;
          }),
        ),
      )
      .toBe(true);
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      .toBe(true);
    if (width !== 320)
      await page.screenshot({
        path: `artifacts/ingredient-categories-${width}.png`,
        fullPage: true,
      });
  }
  await page.getByRole('button', { name: '更多菌菇', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('搜索菌菇').fill('蟹味菇');
  const choice = dialog.getByRole('button', { name: '蟹味菇', exact: true });
  for (const checked of [true, false, true]) {
    await choice.click();
    await expect(choice).toHaveAttribute('aria-pressed', String(checked));
    await expect(choice).toBeEnabled();
  }
  await dialog.getByRole('button', { name: '选好了', exact: true }).click();
  const mushroom = page.getByRole('region', { name: '菌菇', exact: true });
  await expect(mushroom.locator('.ingredient-preview button').first()).toHaveText('蟹味菇');
  await page.reload();
  await expect(mushroom.locator('.ingredient-preview button').first()).toHaveText('蟹味菇');
  const other = await context.newPage();
  await other.goto('./');
  await expect(
    other
      .getByRole('region', { name: '菌菇', exact: true })
      .locator('.ingredient-preview button')
      .first(),
  ).toHaveText('蟹味菇');
  const state = await (await page.request.get('http://127.0.0.1:4173/api/state')).json();
  expect(state.backup.ingredientUsage['crab-mushroom']).toBe(2);
  await other.close();
});

test('精细库存一键重置并可撤销，重新选择后保留粗略清单与个人偏好', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: '鸡蛋', exact: true }).click();
  await page.getByRole('button', { name: /^精细菜谱/ }).click();
  await page.getByRole('button', { name: /先用演示食材试试看/ }).click();
  await page.getByRole('button', { name: '6 人', exact: true }).click();
  await expect(page.getByRole('button', { name: '6 人', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  const fridge = page.locator('.fridge-panel');
  await fridge.getByRole('button', { name: '重置食材', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(fridge.getByText('先看看家里有什么', { exact: true })).toBeVisible();
  await fridge.getByRole('button', { name: '撤销', exact: true }).click();
  await expect(fridge.locator('.inventory-count strong')).toHaveText('13');
  await fridge.getByRole('button', { name: '重置食材', exact: true }).click();
  await fridge.getByRole('button', { name: '添加我的食材', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByPlaceholder('搜索名称或别名，如番茄、马铃薯').fill('虾仁');
  await dialog.getByRole('button', { name: /^虾仁/ }).click();
  await dialog.getByRole('button', { name: '加入我的食材', exact: true }).click();
  await expect(fridge.getByRole('button', { name: '移除虾仁', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '6 人', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.reload();
  await expect(fridge.locator('.inventory-count strong')).toHaveText('1');
  await page.getByRole('button', { name: /^粗略菜谱/ }).click();
  await expect(page.getByText('已选 1 种', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '移除鸡蛋', exact: true })).toBeVisible();
});
