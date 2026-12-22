import { test, expect } from './fixtures';
import type { Page } from '@playwright/test';

async function addLot(page: Page, ingredientId: string, quantityGrams: number | null = null) {
  const state = await (await page.request.get('http://127.0.0.1:4173/api/state')).json();
  const response = await page.request.post('http://127.0.0.1:4173/api/command', {
    headers: { Origin: 'http://127.0.0.1:4173', 'X-Shiwei-Request': '1' },
    data: {
      command: 'saveLot',
      version: state.version,
      requestId: crypto.randomUUID(),
      args: {
        value: {
          id: crypto.randomUUID(),
          ingredientId,
          customName: '',
          quantityGrams,
          plannedUseDate: null,
          revision: 0,
        },
      },
    },
  });
  expect(response.ok()).toBeTruthy();
}

test('首页展开与整类移除：可取消，确认后删除全部批次并刷新保存', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 900 });
  await page.goto('./');
  await page.getByRole('button', { name: /^精细菜谱/ }).click();
  await page.getByRole('button', { name: /先用演示食材试试看/ }).click();
  await addLot(page, 'egg', 200);
  await page.reload();
  await page.getByRole('button', { name: '推荐今天的菜单', exact: true }).click();
  await expect(page.locator('.menu-card')).toHaveCount(3);
  const fridge = page.locator('.fridge-panel');
  await fridge.getByRole('button', { name: '展开其余 5 种' }).click();
  await expect(fridge.getByRole('button', { name: '移除大蒜', exact: true })).toBeVisible();
  await fridge.getByRole('button', { name: '移除鸡蛋', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('全部 2 个批次');
  await page.getByRole('button', { name: '保留', exact: true }).click();
  await expect(fridge.getByRole('button', { name: '移除鸡蛋', exact: true })).toBeVisible();
  await fridge.getByRole('button', { name: '移除鸡蛋', exact: true }).click();
  await page.getByRole('button', { name: '确认移除', exact: true }).click();
  await expect(page.getByRole('dialog')).not.toBeVisible();
  await expect(fridge.getByRole('button', { name: '移除鸡蛋', exact: true })).toHaveCount(0);
  await expect(page.getByText('条件或库存已修改，请重新推荐。')).toBeVisible();
  const state = await (await page.request.get('http://127.0.0.1:4173/api/state')).json();
  expect(
    state.backup.inventoryLots.some((l: { ingredientId: string }) => l.ingredientId === 'egg'),
  ).toBe(false);
  await page.reload();
  await expect(fridge.getByRole('button', { name: '移除鸡蛋', exact: true })).toHaveCount(0);
  await fridge.getByRole('button', { name: /展开其余/ }).click();
  await expect(fridge.getByRole('button', { name: '移除鸡胸肉', exact: true })).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    .toBe(true);
});

test('六人多肉库存的缺口示例展示荤素搭配且换一套能换菜', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto('./');
  await page.getByRole('button', { name: /^精细菜谱/ }).click();
  for (const id of [
    'broccoli',
    'shrimp',
    'beef',
    'potato',
    'carrot',
    'thigh',
    'onion',
    'egg',
    'chicken',
    'lettuce',
    'cabbage',
  ])
    await addLot(page, id);
  await page.reload();
  await page.getByRole('button', { name: '6 人', exact: true }).click();
  await page
    .getByRole('group', { name: '每人一餐热量 千卡' })
    .getByRole('button', { name: '不限', exact: true })
    .click();
  await page.getByRole('button', { name: '60 分钟', exact: true }).click();
  await page.getByRole('button', { name: '推荐今天的菜单', exact: true }).click();
  const example = page.locator('.fine-gap-example');
  await expect(example.locator('.meal-balance')).toContainText('2 道荤菜', { timeout: 45000 });
  await expect(example.locator('.fine-size-label')).toHaveText('6 人份 · 4 道菜 + 主食');
  await expect(example).toContainText('还不符合当前条件');
  const title = await example.locator('h4').textContent();
  await example.getByRole('button', { name: '换一套', exact: true }).click();
  await expect(example.locator('h4')).not.toHaveText(title!);
  await expect(example.locator('.meal-balance')).toContainText('2 道荤菜');
});
