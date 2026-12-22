import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import {
  randomBytes,
  randomUUID,
  scrypt as scryptCallback,
  timingSafeEqual,
  createHash,
} from 'node:crypto';
import { promisify } from 'node:util';
import { mkdirSync, existsSync, statSync, readFileSync } from 'node:fs';
import { resolve, dirname, extname, sep } from 'node:path';
import { z } from 'zod';
import { createMemoryDatabase, hydrateAccountSnapshot, epoch } from '../src/db/database';
import { exportBackup, parseBackup } from '../src/services/storage';
import { defaults } from '../src/domain/types';
import { catalogVersion } from '../src/data/catalog';
import { commandEnvelopeSchema, executeCommand } from './commands';
const scrypt = promisify(scryptCallback);
const MAX_BYTES = 11 * 1024 * 1024;
const SESSION_MS = 7 * 86400000;
const digest = (text: string) => createHash('sha256').update(text).digest('hex');
const credentials = z.object({
  username: z
    .string()
    .trim()
    .min(3)
    .max(32)
    .regex(/^[a-zA-Z0-9_]+$/, '用户名用 3–32 位字母、数字或下划线'),
  password: z.string().min(10, '密码至少 10 位').max(128),
});
const passwordInput = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string().min(10, '新密码至少 10 位').max(128),
});
class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
type User = { id: string; username: string; password_hash: string; salt: string };
type AccountRow = { version: number; epoch: number; body: string };
export interface ServerOptions {
  databasePath: string;
  appOrigin?: string;
  production?: boolean;
  staticDir?: string;
  basePath?: string;
  registration?: boolean;
  testMode?: boolean;
  trustProxy?: boolean;
}
export function createApplication(options: ServerOptions) {
  if (
    options.production &&
    (!options.appOrigin || new URL(options.appOrigin).protocol !== 'https:')
  )
    throw Error('生产环境必须配置 HTTPS APP_ORIGIN');
  if (options.databasePath !== ':memory:')
    mkdirSync(dirname(resolve(options.databasePath)), { recursive: true });
  const sql = new DatabaseSync(options.databasePath);
  sql.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;');
  sql.exec(`CREATE TABLE IF NOT EXISTS app_users(id TEXT PRIMARY KEY,username TEXT NOT NULL UNIQUE,password_hash TEXT NOT NULL,salt TEXT NOT NULL,created_at INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS sessions(token_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,expires_at INTEGER NOT NULL);
 CREATE INDEX IF NOT EXISTS session_expiry ON sessions(expires_at);
 CREATE TABLE IF NOT EXISTS account_data(user_id TEXT PRIMARY KEY REFERENCES app_users(id) ON DELETE CASCADE,version INTEGER NOT NULL DEFAULT 0,epoch INTEGER NOT NULL DEFAULT 0,body TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS command_receipts(user_id TEXT NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,request_id TEXT NOT NULL,result TEXT NOT NULL,created_at INTEGER NOT NULL,PRIMARY KEY(user_id,request_id));
 CREATE TABLE IF NOT EXISTS rate_limits(key TEXT PRIMARY KEY,start_at INTEGER NOT NULL,count INTEGER NOT NULL);`);
  const locks = new Map<string, Promise<unknown>>();
  const allowedOrigins = new Set(
    [
      options.appOrigin,
      ...(!options.production
        ? [
            'http://127.0.0.1:5173',
            'http://localhost:5173',
            'http://127.0.0.1:4173',
            'http://localhost:4173',
          ]
        : []),
    ].filter(Boolean),
  );
  const basePath = (options.basePath || '/fridge-menu/').replace(/\/?$/, '/');
  const cookieName = options.production ? '__Host-shiwei_session' : 'shiwei_session';
  function json(res: ServerResponse, status: number, body: unknown) {
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    });
    res.end(JSON.stringify(body));
  }
  function cookie(res: ServerResponse, token: string, maxAge = SESSION_MS / 1000) {
    res.setHeader(
      'Set-Cookie',
      `${cookieName}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${options.production ? '; Secure' : ''}`,
    );
  }
  function session(req: IncomingMessage): User | null {
    const token = (req.headers.cookie || '')
      .split(';')
      .map((s) => s.trim())
      .find((s) => s.startsWith(`${cookieName}=`))
      ?.slice(cookieName.length + 1);
    if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
    return (
      (sql
        .prepare(
          'SELECT u.* FROM sessions s JOIN app_users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?',
        )
        .get(digest(token), Date.now()) as unknown as User) || null
    );
  }
  function requireUser(req: IncomingMessage) {
    const user = session(req);
    if (!user) throw new HttpError(401, '登录已过期，请重新登录');
    return user;
  }
  function publicUser(user: User) {
    return { id: user.id, username: user.username };
  }
  function makeSession(res: ServerResponse, user: User) {
    const token = randomBytes(32).toString('hex');
    sql.prepare('DELETE FROM sessions WHERE expires_at<=?').run(Date.now());
    sql
      .prepare('INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)')
      .run(digest(token), user.id, Date.now() + SESSION_MS);
    cookie(res, token);
  }
  function state(userId: string) {
    const row = sql
      .prepare('SELECT version,epoch,body FROM account_data WHERE user_id=?')
      .get(userId) as unknown as AccountRow;
    return { version: row.version, epoch: row.epoch, backup: JSON.parse(row.body) };
  }
  function rate(req: IncomingMessage, scope: string, name: string, max: number, window: number) {
    if (options.testMode && !options.production) return;
    const ip = options.trustProxy
      ? String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown')
          .split(',')[0]
          .trim()
      : req.socket.remoteAddress || 'unknown';
    for (const key of [digest(`${scope}:ip:${ip}`), digest(`${scope}:user:${name}`)]) {
      const now = Date.now();
      const row = sql.prepare('SELECT start_at,count FROM rate_limits WHERE key=?').get(key) as
        | { start_at: number; count: number }
        | undefined;
      if (row && now - row.start_at < window && row.count >= max)
        throw new HttpError(429, '尝试过于频繁，请稍后再试');
      sql
        .prepare(
          'INSERT INTO rate_limits(key,start_at,count) VALUES(?,?,1) ON CONFLICT(key) DO UPDATE SET start_at=?,count=?',
        )
        .run(
          key,
          now,
          row && now - row.start_at < window ? row.start_at : now,
          row && now - row.start_at < window ? row.count + 1 : 1,
        );
    }
    sql.prepare('DELETE FROM rate_limits WHERE start_at<?').run(Date.now() - 86400000);
  }
  async function body(req: IncomingMessage) {
    if (!req.headers['content-type']?.startsWith('application/json'))
      throw new HttpError(415, '请求必须使用 JSON');
    let size = 0;
    const chunks: Buffer[] = [];
    for await (const chunk of req) {
      const bytes = Buffer.from(chunk);
      size += bytes.length;
      if (size > MAX_BYTES) throw new HttpError(413, '请求文件过大');
      chunks.push(bytes);
    }
    try {
      return JSON.parse(Buffer.concat(chunks).toString('utf8'));
    } catch {
      throw new HttpError(400, 'JSON 格式无效');
    }
  }
  function csrf(req: IncomingMessage) {
    if (req.headers['x-shiwei-request'] !== '1') throw new HttpError(403, '请求来源校验失败');
    const origin = req.headers.origin;
    const own = `http://${req.headers.host}`;
    if (
      !origin ||
      (!allowedOrigins.has(origin) &&
        !(
          !options.production &&
          /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin) &&
          origin === own
        ))
    )
      throw new HttpError(403, '请求来源不受信任');
  }
  async function passwordHash(password: string, salt: string) {
    return Buffer.from((await scrypt(password, salt, 64)) as Buffer).toString('hex');
  }
  async function validPassword(password: string, user: User | null) {
    const hash = await passwordHash(password, user?.salt || 'shiwei-nonexistent-account');
    return (
      !!user && timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(user.password_hash, 'hex'))
    );
  }
  function blank() {
    return {
      applicationId: 'fridge-menu',
      formatVersion: 2,
      catalogVersion,
      exportedAt: new Date().toISOString(),
      inventoryLots: [],
      settings: defaults,
      mealPlans: [],
      favorites: [],
      inventoryOperations: [],
      roughIngredients: [],
      roughMeals: [],
      preferredMode: 'rough',
    };
  }
  async function locked<T>(id: string, fn: () => Promise<T>) {
    const previous = locks.get(id) || Promise.resolve();
    const pending = previous.catch(() => {}).then(fn);
    locks.set(id, pending);
    try {
      return await pending;
    } finally {
      if (locks.get(id) === pending) locks.delete(id);
    }
  }
  const server = createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    res.setHeader('X-Frame-Options', 'DENY');
    if (options.production) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
    try {
      const url = new URL(
        req.url || '/',
        options.appOrigin || `http://${req.headers.host || 'localhost'}`,
      );
      const path = url.pathname;
      if (path.startsWith('/api/')) {
        if (req.method !== 'GET') csrf(req);
        if (path === '/api/health' && req.method === 'GET') {
          json(res, 200, { ok: true });
          return;
        }
        if (path === '/api/auth/session' && req.method === 'GET') {
          const user = session(req);
          json(res, 200, { user: user ? publicUser(user) : null });
          return;
        }
        if (
          (path === '/api/auth/register' || path === '/api/auth/login') &&
          req.method === 'POST'
        ) {
          const parsed = credentials.parse(await body(req));
          const username = parsed.username.toLowerCase();
          const register = path.endsWith('register');
          rate(
            req,
            register ? 'register' : 'login',
            username,
            register ? 10 : 30,
            register ? 3600000 : 900000,
          );
          if (register && options.registration === false)
            throw new HttpError(403, '当前暂未开放注册');
          let user =
            (sql
              .prepare('SELECT * FROM app_users WHERE username=?')
              .get(username) as unknown as User) || null;
          if (register) {
            if (user) throw new HttpError(409, '用户名已被使用');
            const salt = randomBytes(16).toString('hex'),
              hash = await passwordHash(parsed.password, salt);
            user = { id: randomUUID(), username, salt, password_hash: hash };
            sql.exec('BEGIN IMMEDIATE');
            try {
              sql
                .prepare('INSERT INTO app_users VALUES(?,?,?,?,?)')
                .run(user.id, username, hash, salt, Date.now());
              sql
                .prepare('INSERT INTO account_data(user_id,body) VALUES(?,?)')
                .run(user.id, JSON.stringify(blank()));
              sql.exec('COMMIT');
            } catch (e) {
              sql.exec('ROLLBACK');
              if (String(e).includes('UNIQUE')) throw new HttpError(409, '用户名已被使用');
              throw e;
            }
          } else if (!(await validPassword(parsed.password, user)))
            throw new HttpError(401, '用户名或密码不正确');
          makeSession(res, user!);
          json(res, 200, { user: publicUser(user!), state: state(user!.id) });
          return;
        }
        const user = requireUser(req);
        if (path === '/api/auth/logout' && req.method === 'POST') {
          const token = (req.headers.cookie || '')
            .split(';')
            .map((s) => s.trim())
            .find((s) => s.startsWith(`${cookieName}=`))
            ?.slice(cookieName.length + 1);
          if (token) sql.prepare('DELETE FROM sessions WHERE token_hash=?').run(digest(token));
          cookie(res, '', 0);
          json(res, 200, { ok: true });
          return;
        }
        if (path === '/api/auth/password' && req.method === 'POST') {
          const input = passwordInput.parse(await body(req));
          rate(req, 'password', user.id, 10, 3600000);
          await locked(user.id, async () => {
            const current = requireUser(req);
            if (!(await validPassword(input.currentPassword, current)))
              throw new HttpError(400, '当前密码不正确');
            const salt = randomBytes(16).toString('hex'),
              hash = await passwordHash(input.newPassword, salt);
            sql.exec('BEGIN IMMEDIATE');
            try {
              sql
                .prepare('UPDATE app_users SET salt=?,password_hash=? WHERE id=?')
                .run(salt, hash, current.id);
              sql.prepare('DELETE FROM sessions WHERE user_id=?').run(current.id);
              sql.exec('COMMIT');
            } catch (e) {
              sql.exec('ROLLBACK');
              throw e;
            }
            makeSession(res, current);
          });
          json(res, 200, { ok: true });
          return;
        }
        if (path === '/api/state' && req.method === 'GET') {
          json(res, 200, state(user.id));
          return;
        }
        if (path === '/api/command' && req.method === 'POST') {
          const input = commandEnvelopeSchema.parse(await body(req));
          const result = await locked(user.id, async () => {
            requireUser(req);
            const receipt = sql
              .prepare('SELECT result FROM command_receipts WHERE user_id=? AND request_id=?')
              .get(user.id, input.requestId) as { result: string } | undefined;
            if (receipt) return { result: JSON.parse(receipt.result), state: state(user.id) };
            const before = state(user.id);
            if (input.version !== before.version)
              throw new HttpError(409, '其他设备已更新数据，已为你刷新，请核对后重试');
            const memory = await createMemoryDatabase(`server-${randomUUID()}`);
            try {
              await hydrateAccountSnapshot(before.backup, before.epoch, memory);
              const value = await executeCommand(input.command, input.args, memory);
              const backup = await exportBackup(memory);
              const serialized = JSON.stringify(backup);
              if (Buffer.byteLength(serialized) > 10 * 1024 * 1024)
                throw new HttpError(413, '账号数据超过 10 MB，请先导出并整理历史数据');
              await parseBackup({
                size: Buffer.byteLength(serialized),
                text: async () => serialized,
              });
              const nextEpoch = await epoch(memory);
              sql.exec('BEGIN IMMEDIATE');
              try {
                const write = sql
                  .prepare(
                    'UPDATE account_data SET body=?,version=version+1,epoch=? WHERE user_id=? AND version=?',
                  )
                  .run(serialized, nextEpoch, user.id, before.version);
                if (write.changes !== 1) throw new HttpError(409, '账号数据已变化，请刷新重试');
                sql
                  .prepare('INSERT INTO command_receipts VALUES(?,?,?,?)')
                  .run(user.id, input.requestId, JSON.stringify(value ?? null), Date.now());
                sql
                  .prepare('DELETE FROM command_receipts WHERE created_at<?')
                  .run(Date.now() - 7 * 86400000);
                sql.exec('COMMIT');
              } catch (e) {
                sql.exec('ROLLBACK');
                throw e;
              }
              return { result: value ?? null, state: state(user.id) };
            } finally {
              memory.close();
            }
          });
          json(res, 200, result);
          return;
        }
        throw new HttpError(404, '接口不存在');
      }
      if (!options.staticDir || !['GET', 'HEAD'].includes(req.method || ''))
        throw new HttpError(404, '页面不存在');
      if (path === '/' || path === basePath.slice(0, -1)) {
        res.writeHead(302, { Location: basePath });
        res.end();
        return;
      }
      if (!path.startsWith(basePath)) throw new HttpError(404, '页面不存在');
      const root = resolve(options.staticDir),
        relative = decodeURIComponent(path.slice(basePath.length)),
        file = resolve(root, relative || 'index.html');
      if (file !== root && !file.startsWith(root + sep)) throw new HttpError(403, '路径无效');
      if (!existsSync(file) || !statSync(file).isFile()) throw new HttpError(404, '资源不存在');
      const mime: Record<string, string> = {
        '.html': 'text/html; charset=utf-8',
        '.js': 'text/javascript; charset=utf-8',
        '.css': 'text/css; charset=utf-8',
        '.json': 'application/json; charset=utf-8',
        '.svg': 'image/svg+xml',
        '.png': 'image/png',
        '.ico': 'image/x-icon',
      };
      res.setHeader(
        'Content-Security-Policy',
        "default-src 'self'; script-src 'self'; worker-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
      );
      res.writeHead(200, {
        'Content-Type': mime[extname(file)] || 'application/octet-stream',
        'Cache-Control': file.endsWith('index.html')
          ? 'no-cache'
          : 'public, max-age=31536000, immutable',
      });
      res.end(req.method === 'HEAD' ? undefined : readFileSync(file));
    } catch (e) {
      if (res.headersSent) {
        res.end();
        return;
      }
      const internal =
        !(e instanceof HttpError) && !(e instanceof z.ZodError) && !!(e as { code?: string })?.code;
      const status = internal ? 500 : e instanceof HttpError ? e.status : 400;
      json(res, status, {
        error: internal
          ? '账号服务暂时无法保存，请稍后重试'
          : e instanceof z.ZodError
            ? '输入格式不正确：' + e.issues[0].message
            : e instanceof Error
              ? e.message
              : '操作失败，请重试',
      });
    }
  });
  server.on('close', () => sql.close());
  server.requestTimeout = 35000;
  server.headersTimeout = 10000;
  return { server, closeDatabase: () => sql.close() };
}
