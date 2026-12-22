import { test, expect } from '@playwright/test';
import type { Backup } from '../../src/services/storage';
test('Pages 云端邮箱登录、修改、刷新恢复，不依赖本地 API', async ({ page }) => {
  const owner = '11111111-1111-4111-8111-111111111111';
  let payload: unknown = null,
    revision = 0,
    dataEpoch = 0,
    apiCalls = 0;
  const token = {
    access_token: 'test-access-token',
    refresh_token: 'test-refresh-token',
    expires_in: 3600,
    token_type: 'bearer',
    user: {
      id: owner,
      aud: 'authenticated',
      role: 'authenticated',
      email: 'pages@example.com',
      email_confirmed_at: new Date().toISOString(),
      app_metadata: { provider: 'email' },
      user_metadata: {},
      created_at: new Date().toISOString(),
    },
  };
  page.on('request', (r) => {
    if (new URL(r.url()).pathname.startsWith('/api/')) apiCalls++;
  });
  await page.route('https://shiwei-test.supabase.co/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (route.request().method() === 'OPTIONS') {
      await route.fulfill({
        status: 200,
        headers: {
          'access-control-allow-origin': '*',
          'access-control-allow-headers': '*',
          'access-control-allow-methods': 'GET, POST, PUT, OPTIONS',
        },
      });
      return;
    }
    const headers = { 'access-control-allow-origin': '*', 'content-type': 'application/json' };
    if (path === '/auth/v1/token') {
      await route.fulfill({ status: 200, headers, body: JSON.stringify(token) });
      return;
    }
    if (path === '/auth/v1/user') {
      await route.fulfill({ status: 200, headers, body: JSON.stringify(token.user) });
      return;
    }
    if (path === '/auth/v1/logout') {
      await route.fulfill({ status: 204, headers });
      return;
    }
    if (path === '/rest/v1/shiwei_snapshots') {
      await route.fulfill({
        status: 200,
        headers,
        body: revision ? JSON.stringify({ payload, revision, data_epoch: dataEpoch }) : 'null',
      });
      return;
    }
    if (path === '/rest/v1/rpc/save_shiwei_snapshot') {
      const body = route.request().postDataJSON();
      expect(body.p_expected_revision).toBe(revision);
      payload = body.p_payload;
      dataEpoch = body.p_data_epoch;
      revision++;
      await route.fulfill({ status: 200, headers, body: JSON.stringify(revision) });
      return;
    }
    await route.fulfill({ status: 404, headers, body: '{}' });
  });
  await page.goto('http://127.0.0.1:4174/fridge-menu/');
  await page.getByLabel('邮箱', { exact: true }).fill('pages@example.com');
  await page.getByLabel('密码', { exact: true }).fill('example-password');
  await page.getByRole('button', { name: '登录拾味', exact: true }).click();
  await page.getByRole('button', { name: '鸡蛋', exact: true }).click();
  await expect(page.getByText('已选 1 种')).toBeVisible();
  await page.reload();
  await expect(page.getByText('已选 1 种')).toBeVisible();
  await page.getByRole('button', { name: /^精细菜谱/ }).click();
  await page.getByRole('button', { name: /先用演示食材试试看/ }).click();
  await page.getByRole('button', { name: '移除鸡蛋', exact: true }).click();
  await page.getByRole('button', { name: '确认移除', exact: true }).click();
  await expect(page.getByRole('dialog')).not.toBeVisible();
  expect((payload as Backup).inventoryLots.some((l) => l.ingredientId === 'egg')).toBe(false);
  expect((payload as Backup).roughIngredients).toHaveLength(1);
  await page.reload();
  await page.getByRole('button', { name: /展开其余/ }).click();
  await expect(page.getByRole('button', { name: '移除鸡胸肉', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '移除鸡蛋', exact: true })).toHaveCount(0);
  await page.goto('http://127.0.0.1:4174/fridge-menu/#/settings');
  await expect(page.getByText('pages@example.com', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '退出登录' }).click();
  await expect(page.getByRole('button', { name: '登录拾味', exact: true })).toBeVisible();
  expect(apiCalls).toBe(0);
});
test('邮箱注册需要确认时显示下一步，不误报已登录', async ({ page }) => {
  await page.route('https://shiwei-test.supabase.co/**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' },
      body: JSON.stringify({
        id: 'user',
        email: 'new@example.com',
        identities: [],
        user_metadata: {},
        app_metadata: {},
        created_at: new Date().toISOString(),
      }),
    });
  });
  await page.goto('http://127.0.0.1:4174/fridge-menu/');
  await page.getByRole('button', { name: '注册账号', exact: true }).click();
  await page.getByLabel('邮箱', { exact: true }).fill('new@example.com');
  await page.getByLabel('密码', { exact: true }).fill('example-password');
  await page.getByLabel('确认密码').fill('example-password');
  await page.getByRole('button', { name: '创建账号并进入' }).click();
  await expect(page.getByRole('status')).toContainText('验证链接');
  await expect(page.getByRole('button', { name: '登录拾味' })).toBeVisible();
  await expect(page.getByRole('button', { name: '鸡蛋', exact: true })).toHaveCount(0);
});
