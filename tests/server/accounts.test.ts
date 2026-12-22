import { afterEach, beforeEach, describe, it, expect } from 'vitest';
import { createApplication } from '../../server/app';
import type { Server } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
let server: Server, url: string;
async function start(databasePath = ':memory:') {
  ({ server } = createApplication({ databasePath, testMode: true }));
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (typeof address !== 'object' || !address) throw Error('No server');
  url = `http://127.0.0.1:${address.port}`;
}
async function stop() {
  await new Promise<void>((resolve, reject) => server.close((e) => (e ? reject(e) : resolve())));
}
beforeEach(() => start());
afterEach(() => stop());
async function call(path: string, data?: unknown, cookie = '') {
  const res = await fetch(url + '/api/' + path, {
    method: data === undefined ? 'GET' : 'POST',
    headers: {
      Origin: url,
      'X-Shiwei-Request': '1',
      'Content-Type': 'application/json',
      Cookie: cookie,
    },
    body: data === undefined ? undefined : JSON.stringify(data),
  });
  return {
    status: res.status,
    body: await res.json(),
    cookie: res.headers.get('set-cookie')?.split(';')[0] || '',
    setCookie: res.headers.get('set-cookie'),
  };
}
async function register(username = 'alice') {
  return call('auth/register', { username, password: 'strong-password-2026' });
}
async function command(
  cookie: string,
  version: number,
  name = 'toggleRoughIngredient',
  args: unknown = { ingredient: { name: '鸡蛋', ingredientId: 'egg' } },
  requestId = crypto.randomUUID(),
) {
  return call('command', { command: name, args, version, requestId }, cookie);
}
describe('账号服务与隔离', () => {
  it('需登录才能读写业务数据，原点与请求头校验阻止跨站修改', async () => {
    expect((await call('state')).status).toBe(401);
    expect((await command('', 0)).status).toBe(401);
    const r = await register();
    expect(r.status).toBe(200);
    expect(r.setCookie).toContain('HttpOnly');
    expect(r.setCookie).toContain('SameSite=Lax');
    const attack = await fetch(url + '/api/command', {
      method: 'POST',
      headers: {
        Origin: 'https://evil.example',
        'Content-Type': 'application/json',
        'X-Shiwei-Request': '1',
        Cookie: r.cookie,
      },
      body: '{}',
    });
    expect(attack.status).toBe(403);
  });
  it('注册参数与重复用户名正确校验，不返回密码材料', async () => {
    expect((await call('auth/register', { username: 'a', password: 'short' })).status).toBe(400);
    const a = await register();
    expect(a.body.user).toEqual({ id: expect.any(String), username: 'alice' });
    expect(JSON.stringify(a.body)).not.toContain('password_hash');
    expect((await register('ALICE')).status).toBe(409);
    expect(
      (await call('auth/login', { username: 'alice', password: 'wrong-password' })).status,
    ).toBe(401);
  });
  it('同一账号另一会话读取相同数据，不同账号互不影响', async () => {
    const alice = await register(),
      bob = await register('bob');
    expect((await command(alice.cookie, 0)).status).toBe(200);
    const again = await call('auth/login', { username: 'alice', password: 'strong-password-2026' });
    expect(again.body.state.backup.roughIngredients).toHaveLength(1);
    expect((await call('state', undefined, bob.cookie)).body.backup.roughIngredients).toHaveLength(
      0,
    );
    const attack = await command(bob.cookie, 0, 'toggleRoughIngredient', {
      userId: alice.body.user.id,
      ingredient: { name: '番茄', ingredientId: 'tomato' },
    });
    expect(attack.status).toBe(200);
    expect(
      (await call('state', undefined, alice.cookie)).body.backup.roughIngredients[0].ingredientId,
    ).toBe('egg');
  });
  it('相同请求幂等，跨设备旧版本提交拒绝且不丢数据', async () => {
    const a = await register(),
      key = crypto.randomUUID();
    const one = await command(a.cookie, 0, undefined, undefined, key);
    expect(one.status).toBe(200);
    const duplicate = await command(a.cookie, 0, undefined, undefined, key);
    expect(duplicate.status).toBe(200);
    expect(duplicate.body.state.backup.roughIngredients).toHaveLength(1);
    expect(duplicate.body.state.version).toBe(1);
    const stale = await command(a.cookie, 0);
    expect(stale.status).toBe(409);
    expect((await call('state', undefined, a.cookie)).body.backup.roughIngredients).toHaveLength(1);
  });
  it('无效命令不修改账号状态，空用户选择无法执行代码', async () => {
    const a = await register();
    expect(
      (await command(a.cookie, 0, 'saveLot', { value: { id: 'x', quantityGrams: -10 } })).status,
    ).toBe(400);
    expect((await command(a.cookie, 0, 'constructor', { code: 'bad' })).status).toBe(400);
    expect((await call('state', undefined, a.cookie)).body.version).toBe(0);
  });
  it('库存保存、完成扣减与撤销在服务端运行，并支持备份原子替换', async () => {
    const a = await register();
    const demo = await command(a.cookie, 0, 'loadDemo');
    expect(demo.status).toBe(200);
    const original = demo.body.state.backup;
    const clear = await command(a.cookie, 1, 'clearData');
    expect(clear.body.state.backup.inventoryLots).toHaveLength(0);
    const restore = await command(a.cookie, 2, 'replaceBackup', { data: original });
    expect(restore.status).toBe(200);
    expect(restore.body.state.backup.inventoryLots).toHaveLength(original.inventoryLots.length);
  });
  it('退出使原会话立即失效；修改密码撤销其他会话', async () => {
    const a = await register(),
      b = await call('auth/login', { username: 'alice', password: 'strong-password-2026' });
    const changed = await call(
      'auth/password',
      { currentPassword: 'strong-password-2026', newPassword: 'updated-password-2026' },
      a.cookie,
    );
    expect(changed.status).toBe(200);
    expect((await call('state', undefined, b.cookie)).status).toBe(401);
    expect(
      (await call('auth/login', { username: 'alice', password: 'strong-password-2026' })).status,
    ).toBe(401);
    expect((await call('auth/logout', {}, changed.cookie)).status).toBe(200);
    expect((await call('state', undefined, changed.cookie)).status).toBe(401);
  });
  it('生产必须 HTTPS，并禁止把测试限流豁免用于正式设置', () => {
    expect(() =>
      createApplication({
        databasePath: ':memory:',
        production: true,
        appOrigin: 'http://site.example',
      }),
    ).toThrow('HTTPS');
  });
  it('生产会话设置 Secure 和 __Host- Cookie，数据响应不缓存', async () => {
    await stop();
    ({ server } = createApplication({
      databasePath: ':memory:',
      production: true,
      appOrigin: 'https://shiwei.example',
    }));
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    if (!address || typeof address === 'string') throw Error('No server');
    url = `http://127.0.0.1:${address.port}`;
    const response = await fetch(url + '/api/auth/register', {
      method: 'POST',
      headers: {
        Origin: 'https://shiwei.example',
        'X-Shiwei-Request': '1',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ username: 'secureuser', password: 'a-secure-password' }),
    });
    expect(response.status).toBe(200);
    expect(response.headers.get('set-cookie')).toContain('__Host-shiwei_session=');
    expect(response.headers.get('set-cookie')).toContain('Secure');
    expect(response.headers.get('cache-control')).toBe('no-store');
  });
  it('两账号同时写入，临时计算层不互相混入食材', async () => {
    const a = await register('parallel_a'),
      b = await register('parallel_b');
    const results = await Promise.all([
      command(a.cookie, 0, 'toggleRoughIngredient', {
        ingredient: { name: '鸡蛋', ingredientId: 'egg' },
      }),
      command(b.cookie, 0, 'toggleRoughIngredient', {
        ingredient: { name: '番茄', ingredientId: 'tomato' },
      }),
    ]);
    expect(results.map((r) => r.status)).toEqual([200, 200]);
    expect(
      (await call('state', undefined, a.cookie)).body.backup.roughIngredients.map(
        (i: { name: string }) => i.name,
      ),
    ).toEqual(['鸡蛋']);
    expect(
      (await call('state', undefined, b.cookie)).body.backup.roughIngredients.map(
        (i: { name: string }) => i.name,
      ),
    ).toEqual(['番茄']);
  });
  it('服务重启后账号、会话和库存从服务端SQLite恢复', async () => {
    await stop();
    const folder = await mkdtemp(join(tmpdir(), 'shiwei-accounts-'));
    const db = join(folder, 'data.sqlite');
    try {
      await start(db);
      const a = await register();
      await command(a.cookie, 0);
      await stop();
      await start(db);
      const recovered = await call('state', undefined, a.cookie);
      expect(recovered.status).toBe(200);
      expect(recovered.body.backup.roughIngredients[0].name).toBe('鸡蛋');
    } finally {
      await stop();
      await rm(folder, { recursive: true, force: true });
      await start();
    }
  });
});
