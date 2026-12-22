import { chromium } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
await mkdir('artifacts', { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({
  viewport: { width: 1440, height: 1100 },
  deviceScaleFactor: 1,
});
const auth=await page.request.post('http://127.0.0.1:5173/api/auth/register',{headers:{Origin:'http://127.0.0.1:5173','X-Shiwei-Request':'1'},data:{username:`capture_${Date.now()}`,password:'capture-only-password-2026'}});
if(!auth.ok())throw Error('截图账号创建失败');
await page.goto('http://127.0.0.1:5173/fridge-menu/');
await page.getByRole('button', { name: '用这些食材搭配一餐', exact: true }).waitFor();
await page.screenshot({ path: 'artifacts/home-desktop.png', fullPage: true });
await page.setViewportSize({ width: 390, height: 844 });
await page.screenshot({ path: 'artifacts/home-mobile.png', fullPage: true });
await page.getByRole('button', { name: '番茄', exact: true }).click();
await page.getByRole('button', { name: '鸡蛋', exact: true }).click();
await page.getByRole('button', { name: '用这些食材搭配一餐' }).click();
await page.locator('.rough-meal-card').first().waitFor();
await page.setViewportSize({ width: 1440, height: 1100 });
await page.screenshot({ path: 'artifacts/rough-recipes-desktop.png', fullPage: true });
for (const name of ['番茄', '鸡蛋'])
  await page.getByRole('button', { name: `移除${name}`, exact: true }).click();
for (const name of ['鸡胸肉', '鸡蛋', '生菜', '青椒', '土豆'])
  await page.getByRole('button', { name, exact: true }).click();
await page.getByRole('button', { name: '用这些食材搭配一餐' }).click();
await page.locator('.rough-meal-card').first().waitFor();
await page.screenshot({ path: 'artifacts/whole-meal-desktop.png', fullPage: true });
await page.setViewportSize({ width: 390, height: 844 });
await page.getByRole('heading', { name: '把几样食材，搭成一顿饭' }).scrollIntoViewIfNeeded();
await page.screenshot({ path: 'artifacts/whole-meal-mobile.png', fullPage: false });
await page.getByRole('button', { name: /^精细菜谱/ }).click();
await page.getByRole('button', { name: /先用演示食材试试看/ }).click();
await page.getByRole('button', { name: '推荐今天的菜单', exact: true }).click();
await page.locator('.menu-card').first().waitFor();
await page.setViewportSize({ width: 1440, height: 1100 });
await page.screenshot({ path: 'artifacts/menus-desktop.png', fullPage: true });
console.log('Saved desktop/mobile screenshots to artifacts/.');
await browser.close();
