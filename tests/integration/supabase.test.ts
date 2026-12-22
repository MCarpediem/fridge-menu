import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import { beforeAll, afterAll, describe, it, expect } from 'vitest';
import { emptyCloudBackup } from '../../src/services/cloud-account';
let pg: PGlite;
const alice = '11111111-1111-4111-8111-111111111111',
  bob = '22222222-2222-4222-8222-222222222222';
beforeAll(async () => {
  pg = new PGlite();
  await pg.exec(
    `create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;insert into auth.users values('${alice}'),('${bob}');`,
  );
  await pg.exec(await readFile('supabase/schema.sql', 'utf8'));
}, 30000);
afterAll(async () => {
  await pg?.close();
});
async function asUser(id: string, work: () => Promise<void>) {
  await pg.exec(`set role authenticated;set request.jwt.claim.sub='${id}';`);
  try {
    await work();
  } finally {
    await pg.exec('reset role;reset request.jwt.claim.sub;');
  }
}
async function save(revision: number, id = crypto.randomUUID()) {
  const result = await pg.query<{ revision: number }>(
    'select public.save_shiwei_snapshot($1::jsonb,$2::bigint,$3::bigint,$4::uuid) as revision',
    [JSON.stringify(emptyCloudBackup()), revision, 1, id],
  );
  return result.rows[0].revision;
}
describe('Supabase PostgreSQL 权限与原子保存', () => {
  it('匿名用户不能读表或执行保存函数', async () => {
    await pg.exec('set role anon;');
    try {
      await expect(pg.query('select * from public.shiwei_snapshots')).rejects.toThrow();
      await expect(save(0)).rejects.toThrow();
    } finally {
      await pg.exec('reset role;');
    }
  });
  it('首次保存只能给自己创建记录，重试幂等，旧版本不能覆盖', async () => {
    await asUser(alice, async () => {
      const id = crypto.randomUUID();
      expect(await save(0, id)).toBe(1);
      expect(await save(0, id)).toBe(1);
      expect(await save(0)).toBeNull();
      expect(await save(1)).toBe(2);
    });
  });
  it('账号只可见自己的行，不能用直接 insert/update 绕过版本检查', async () => {
    await asUser(bob, async () => {
      expect((await pg.query('select * from public.shiwei_snapshots')).rows).toHaveLength(0);
      expect(await save(0)).toBe(1);
      expect((await pg.query('select user_id from public.shiwei_snapshots')).rows).toEqual([
        { user_id: bob },
      ]);
      await expect(pg.query('update public.shiwei_snapshots set revision=99')).rejects.toThrow();
      await expect(
        pg.query('insert into public.shiwei_snapshots(user_id,payload) values($1,$2)', [
          alice,
          JSON.stringify(emptyCloudBackup()),
        ]),
      ).rejects.toThrow();
    });
  });
  it('无身份、无效应用标记和缺少格式版本都无法保存', async () => {
    await asUser('', async () => {
      await expect(save(0)).rejects.toThrow();
    });
    await asUser(alice, async () => {
      for (const payload of [
        { formatVersion: 2 },
        { applicationId: 'other', formatVersion: 2 },
        { applicationId: 'fridge-menu' },
      ])
        await expect(
          pg.query('select public.save_shiwei_snapshot($1::jsonb,2,0,$2::uuid)', [
            JSON.stringify(payload),
            crypto.randomUUID(),
          ]),
        ).rejects.toThrow();
    });
  });
});
