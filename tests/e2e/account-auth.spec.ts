import { test, expect, type Browser, type Page } from '@playwright/test';
test('退出登录后，同浏览器另一个标签页立即移除账号数据', async ({ page }) => {
  const username = `tabs_${Date.now()}`;
  await login(page, username, true);
  await page.getByRole('button', { name: '番茄', exact: true }).click();
  await expect(page.getByText('已选 1 种')).toBeVisible();
  const tab = await page.context().newPage();
  await tab.goto('http://127.0.0.1:4173/fridge-menu/');
  await expect(tab.getByText('已选 1 种')).toBeVisible();
  await page.goto('./#/settings');
  await page.getByRole('button', { name: '退出登录', exact: true }).click();
  await expect(page.getByRole('button', { name: '登录拾味', exact: true })).toBeVisible();
  await expect(tab.getByRole('button', { name: '登录拾味', exact: true })).toBeVisible();
  await expect(tab.getByText('已选 1 种')).toHaveCount(0);
  await tab.close();
});
const password = 'account-test-password-2026';
async function login(page: Page, username: string, register = false) {
  await page.goto('./');
  if (register) await page.getByRole('button', { name: '注册账号', exact: true }).click();
  await page.getByLabel('用户名', { exact: true }).fill(username);
  await page.getByLabel('密码', { exact: true }).fill(password);
  if (register) await page.getByLabel('确认密码', { exact: true }).fill(password);
  await page
    .getByRole('button', { name: register ? '创建账号并进入' : '登录拾味', exact: true })
    .click();
  await expect(page.getByRole('button', { name: '番茄', exact: true })).toBeVisible();
}
test('账号注册、另一设备登录读取、其他账号隔离以及退出不泄露数据', async ({ page, browser }) => {
  const username = `user_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  await login(page, username, true);
  await page.getByRole('button', { name: '番茄', exact: true }).click();
  await expect(page.getByText('已选 1 种')).toBeVisible();
  const other = await browser.newContext(),
    device = await other.newPage();
  await login(device, username);
  await expect(device.getByText('已选 1 种')).toBeVisible();
  await device.getByRole('button', { name: '鸡蛋', exact: true }).click();
  await expect(device.getByText('已选 2 种')).toBeVisible();
  await page.reload();
  await expect(page.getByText('已选 2 种')).toBeVisible();
  const third = await browser.newContext(),
    stranger = await third.newPage();
  await login(stranger, `other_${Date.now()}`, true);
  await expect(stranger.getByText('已选 0 种')).toBeVisible();
  await stranger.goto('./#/settings');
  await stranger.getByRole('button', { name: '退出登录', exact: true }).click();
  await expect(stranger.getByRole('button', { name: '登录拾味', exact: true })).toBeVisible();
  await expect(stranger.getByText('已选 2 种')).toHaveCount(0);
  await login(stranger, username);
  await expect(stranger.getByText('已选 2 种')).toBeVisible();
  await other.close();
  await third.close();
});
test('错误密码不能登录，修改密码会撤销其他设备会话', async ({ page, browser }) => {
  const username = `pass_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  await login(page, username, true);
  const other = await browser.newContext(),
    device = await other.newPage();
  await login(device, username);
  await page.goto('./#/settings');
  await page.getByRole('button', { name: '修改密码', exact: true }).click();
  await page.getByLabel('当前密码', { exact: true }).fill(password);
  await page.getByLabel('新密码', { exact: true }).fill(password + 'changed');
  await page.getByLabel('确认新密码', { exact: true }).fill(password + 'changed');
  await page.getByRole('button', { name: '保存新密码' }).click();
  await expect(page.getByText('密码已更新，其他设备的登录已失效。')).toBeVisible();
  await device.reload();
  await expect(device.getByRole('button', { name: '登录拾味', exact: true })).toBeVisible();
  await device.getByLabel('用户名', { exact: true }).fill(username);
  await device.getByLabel('密码', { exact: true }).fill(password);
  await device.getByRole('button', { name: '登录拾味', exact: true }).click();
  await expect(device.getByRole('alert')).toContainText('用户名或密码不正确');
  await other.close();
});
test('同时更新发生冲突时提示刷新，不覆盖其他设备的数据', async ({ page, browser }) => {
  const username = `conflict_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  await login(page, username, true);
  const other = await browser.newContext(),
    device = await other.newPage();
  await login(device, username);
  await page.getByRole('button', { name: '鸡蛋', exact: true }).click();
  await expect(page.getByText('已选 1 种')).toBeVisible();
  await device.getByRole('button', { name: '番茄', exact: true }).click();
  await expect(device.getByRole('status')).toContainText('其他设备已更新数据');
  await expect(device.getByText('已选 1 种')).toBeVisible();
  await device.getByRole('button', { name: '番茄', exact: true }).click();
  await expect(device.getByText('已选 2 种')).toBeVisible();
  await page.reload();
  await expect(page.getByText('已选 2 种')).toBeVisible();
  await other.close();
});
