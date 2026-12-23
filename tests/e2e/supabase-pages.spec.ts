import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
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
  expect((payload as Backup).ingredientUsage.egg).toBe(1);
  await page.getByRole('button', { name: '重置食材', exact: true }).click();
  await expect(page.getByText('已选 0 种', { exact: true })).toBeVisible();
  expect((payload as Backup).roughIngredients).toHaveLength(0);
  await page.getByRole('button', { name: '撤销', exact: true }).click();
  await expect(page.getByText('已选 1 种', { exact: true })).toBeVisible();
  expect((payload as Backup).ingredientUsage.egg).toBe(1);
  await page.reload();
  await expect(page.getByText('已选 1 种')).toBeVisible();
  await page.getByRole('button', { name: /^精细菜谱/ }).click();
  await page.getByRole('button', { name: /先用演示食材试试看/ }).click();
  await page.getByRole('button', { name: /展开其余/ }).click();
  await page.getByRole('button', { name: '移除鸡蛋', exact: true }).click();
  await expect(page.getByRole('button', { name: '移除鸡蛋', exact: true })).toHaveCount(0);
  await page.goto('http://127.0.0.1:4174/fridge-menu/#/recipes');
  const recipe = page.locator('.source-card').first();
  const recipeName = await recipe.locator('h3').innerText();
  await recipe.getByRole('button', { name: '收藏菜谱', exact: true }).click();
  await expect(recipe.getByRole('button', { name: '取消收藏菜谱', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  expect((payload as Backup).favorites).toHaveLength(1);
  await page.goto('http://127.0.0.1:4174/fridge-menu/#/favorites');
  await expect(page.locator('.saved-card h3')).toHaveText(recipeName);
  await page.reload();
  await expect(page.locator('.saved-card h3')).toHaveText(recipeName);
  await page.getByRole('button', { name: /^粗略菜谱/ }).click();
  await expect(page.locator('.saved-card h3')).toHaveText(recipeName);
  await page.getByRole('button', { name: /^精细菜谱/ }).click();
  await expect(page.getByRole('button', { name: /^精细菜谱/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.goto('http://127.0.0.1:4174/fridge-menu/');
  await page.getByRole('button', { name: '重置食材', exact: true }).click();
  await expect(page.getByRole('button', { name: '添加我的食材', exact: true })).toBeVisible();
  expect((payload as Backup).inventoryLots).toHaveLength(0);
  await page.getByRole('button', { name: '撤销', exact: true }).click();
  await expect(page.getByRole('button', { name: '重置食材', exact: true })).toBeVisible();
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
async function mockSignup(
  page: Page,
  mode: 'success' | 'confirmation' | 'existing' | 'old-account',
) {
  const user = {
    id: '22222222-2222-4222-8222-222222222222',
    aud: 'authenticated',
    role: 'authenticated',
    email: 'new@example.com',
    email_confirmed_at: mode === 'confirmation' ? null : new Date().toISOString(),
    identities: [],
    user_metadata: {},
    app_metadata: { provider: 'email' },
    created_at: new Date().toISOString(),
  };
  await page.route('https://shiwei-test.supabase.co/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    const headers = {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': '*',
      'access-control-allow-methods': 'GET, POST, OPTIONS',
      'access-control-expose-headers': 'x-supabase-api-version',
      'x-supabase-api-version': '2024-01-01',
    };
    if (route.request().method() === 'OPTIONS') {
      await route.fulfill({ status: 200, headers });
      return;
    }
    if (path === '/auth/v1/signup' && mode === 'existing') {
      await route.fulfill({
        status: 422,
        headers,
        json: { code: 'user_already_exists', msg: 'User already registered' },
      });
      return;
    }
    if (path === '/auth/v1/token' && mode === 'old-account') {
      await route.fulfill({
        status: 400,
        headers,
        json: { code: 'email_not_confirmed', msg: 'Email not confirmed' },
      });
      return;
    }
    const body =
      path === '/rest/v1/shiwei_snapshots'
        ? null
        : path === '/auth/v1/user'
          ? user
          : mode === 'confirmation'
            ? user
            : {
                access_token: 'signup-test-token',
                refresh_token: 'signup-refresh-token',
                expires_in: 3600,
                token_type: 'bearer',
                user,
              };
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers,
      body: JSON.stringify(body),
    });
  });
  await page.goto('http://127.0.0.1:4174/fridge-menu/');
  if (mode !== 'old-account')
    await page.getByRole('button', { name: '注册账号', exact: true }).click();
  await page.getByLabel('邮箱', { exact: true }).fill('new@example.com');
  await page.getByLabel('密码', { exact: true }).fill('example-password');
  if (mode !== 'old-account') await page.getByLabel('确认密码').fill('example-password');
}

test('关闭邮箱确认后注册直接进入，刷新继续登录', async ({ page }) => {
  await mockSignup(page, 'success');
  await page.getByRole('button', { name: '创建账号并进入' }).click();
  await expect(page.getByRole('button', { name: '鸡蛋', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '登录拾味', exact: true })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('button', { name: '鸡蛋', exact: true })).toBeVisible();
});

test('服务端仍要求邮箱确认时提示配置问题，不声称邮件已发送或登录成功', async ({ page }) => {
  await mockSignup(page, 'confirmation');
  await page.getByRole('button', { name: '创建账号并进入' }).click();
  await expect(page.getByRole('alert')).toContainText('账号服务未开启注册后直接登录');
  await expect(page.getByText('注册邮件已发送', { exact: false })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '鸡蛋', exact: true })).toHaveCount(0);
});

test('旧未确认账号可以用原邮箱密码重新提交注册并进入', async ({ page }) => {
  await mockSignup(page, 'old-account');
  await page.getByRole('button', { name: '登录拾味', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('使用原邮箱和密码再次提交');
  await page.getByRole('button', { name: '注册账号', exact: true }).click();
  await page.getByLabel('确认密码').fill('example-password');
  await page.getByRole('button', { name: '创建账号并进入' }).click();
  await expect(page.getByRole('button', { name: '鸡蛋', exact: true })).toBeVisible();
});

test('已经激活的邮箱重复注册提示切换登录', async ({ page }) => {
  await mockSignup(page, 'existing');
  await page.getByRole('button', { name: '创建账号并进入' }).click();
  await expect(page.getByRole('alert')).toHaveText('这个邮箱已经注册，请切换到登录。');
  await expect(page.getByRole('button', { name: '鸡蛋', exact: true })).toHaveCount(0);
});
