import { test, expect } from './fixtures';

test('精细与粗略共用分类、单行预览和个人常用排序，选择后填写分量', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 900 });
  await page.goto('./');
  await page.getByRole('button', { name: '更多菌菇', exact: true }).click();
  const roughPicker = page.getByRole('dialog');
  await roughPicker.getByLabel('搜索菌菇').fill('白玉菇');
  await roughPicker.getByRole('button', { name: '白玉菇', exact: true }).click();
  await roughPicker.getByRole('button', { name: '选好了', exact: true }).click();
  const roughNames = await page.locator('.ingredient-category-heading h3').allTextContents();
  await page.getByRole('button', { name: /^精细菜谱/ }).click();
  await page.getByRole('button', { name: '添加我的食材', exact: true }).click();
  const editor = page.getByRole('dialog', { name: '给冰箱添点食材', exact: true });
  await expect(editor.locator('.ingredient-category')).toHaveCount(7);
  expect(await editor.locator('.ingredient-category-heading h3').allTextContents()).toEqual(
    roughNames,
  );
  const firstMushroom = editor
    .getByRole('region', { name: '菌菇', exact: true })
    .locator('.ingredient-preview button')
    .first();
  await expect(firstMushroom).toHaveText('白玉菇');
  for (const width of [1280, 360, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await expect
      .poll(() =>
        editor.locator('.ingredient-preview').evaluateAll((rows) =>
          rows.every((row) => {
            const tops = [...row.querySelectorAll('button')].map(
              (b) => b.getBoundingClientRect().top,
            );
            return Math.max(...tops) - Math.min(...tops) < 2;
          }),
        ),
      )
      .toBe(true);
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      .toBe(true);
  }
  await page.setViewportSize({ width: 1280, height: 1000 });
  await page.screenshot({ path: 'artifacts/fine-category-picker-desktop.png' });
  await editor.getByRole('button', { name: '更多菌菇', exact: true }).click();
  const category = page.getByRole('dialog', { name: '选择菌菇', exact: true });
  await category.getByLabel('搜索菌菇').fill('杏鲍菇');
  await category.getByLabel('搜索菌菇').press('Enter');
  await expect(category).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(category).not.toBeVisible();
  await expect(editor).toBeVisible();
  await editor.getByRole('button', { name: '更多菌菇', exact: true }).click();
  await page
    .getByRole('dialog', { name: '选择菌菇', exact: true })
    .getByRole('button', { name: '杏鲍菇', exact: true })
    .click();
  await expect(page.getByRole('dialog', { name: '选择菌菇', exact: true })).toHaveCount(0);
  await expect(editor).toContainText('已选：杏鲍菇');
  await expect(editor.getByLabel('数量', { exact: true })).toBeFocused();
  await editor.getByLabel('数量', { exact: true }).fill('250');
  await editor.locator('input[type="date"]').fill('2099-01-01');
  await expect(page.getByRole('button', { name: '移除杏鲍菇', exact: true })).toHaveCount(0);
  await editor.getByRole('button', { name: '加入我的食材', exact: true }).click();
  await expect(editor).not.toBeVisible();
  await expect(page.getByRole('button', { name: '移除杏鲍菇', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '再添一种食材', exact: true }).click();
  await expect(
    editor
      .getByRole('region', { name: '菌菇', exact: true })
      .locator('.ingredient-preview button')
      .first(),
  ).toHaveText('杏鲍菇');
  // 白玉菇 and 杏鲍菇 each have one selection; deterministic defaults break ties.
  await page.keyboard.press('Escape');
  await page.goto('./#/inventory');
  const card = page
    .locator('.ingredient-card')
    .filter({ has: page.getByRole('heading', { name: '杏鲍菇', exact: true }) });
  await expect(card).toContainText('250 克');
  await expect(card).toContainText('2099-01-01');
  await page.reload();
  await expect(card).toContainText('250 克');
  await page.getByRole('button', { name: /^粗略菜谱/ }).click();
  await expect(page.getByRole('button', { name: '移除白玉菇', exact: true })).toBeVisible();
});

test('精细单行点选和重新选择保持数量单位与批次编辑可用', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: /^精细菜谱/ }).click();
  await page.getByRole('button', { name: '添加我的食材', exact: true }).click();
  const editor = page.getByRole('dialog', { name: '给冰箱添点食材', exact: true });
  await editor.getByRole('button', { name: '番茄', exact: true }).click();
  await editor.getByLabel('数量', { exact: true }).fill('2');
  await editor.getByRole('radio', { name: '个 按数量', exact: true }).click();
  await expect(editor).toContainText('本次数量约 300 克');
  await editor.getByRole('button', { name: '重新选择', exact: true }).click();
  await expect(editor.locator('.ingredient-category')).toHaveCount(7);
  await editor.getByRole('button', { name: '土豆', exact: true }).click();
  await expect(editor.getByRole('radio', { name: '克 按重量', exact: true })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await editor.getByRole('radio', { name: '个 按数量', exact: true }).click();
  await editor.getByRole('button', { name: '加入我的食材', exact: true }).click();
  await page.goto('./#/inventory');
  await expect(page.locator('.ingredient-card strong')).toHaveText('360 克');
  await page.getByRole('button', { name: '编辑', exact: true }).click();
  const editing = page.getByRole('dialog', { name: '编辑食材批次', exact: true });
  await expect(editing.getByLabel('数量', { exact: true })).toHaveValue('360');
  await editing.getByRole('button', { name: '重新选择', exact: true }).click();
  await expect(editing.locator('.ingredient-category')).toHaveCount(7);
  await editing.getByRole('button', { name: '鸡胸肉', exact: true }).click();
  await editing.getByRole('button', { name: '保存修改', exact: true }).click();
  await expect(page.getByRole('heading', { name: '鸡胸肉', exact: true })).toBeVisible();
  await expect(page.locator('.ingredient-card strong')).toHaveText('360 克');
});
