import { createApplication } from './app';
import { resolve } from 'node:path';
const production = process.env.NODE_ENV === 'production';
const { server } = createApplication({
  databasePath: process.env.DATA_PATH || resolve('server-data/shiwei.sqlite'),
  production,
  appOrigin: process.env.APP_ORIGIN,
  basePath: process.env.APP_BASE || '/fridge-menu/',
  staticDir: resolve('dist'),
  registration: process.env.ALLOW_REGISTRATION !== 'false',
  trustProxy: process.env.TRUST_PROXY === 'true',
  testMode: process.env.SHIWEI_TEST_MODE === '1' && !production,
});
const port = Number(process.env.PORT || 8787),
  host = process.env.HOST || '127.0.0.1';
server.listen(port, host, () => console.log(`拾味账号服务：http://${host}:${port}/fridge-menu/`));
for (const signal of ['SIGINT', 'SIGTERM'] as const)
  process.on(signal, () => server.close(() => process.exit(0)));
