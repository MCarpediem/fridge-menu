import { spawnSync } from 'node:child_process';
const result = spawnSync(
  process.execPath,
  ['node_modules/vite/bin/vite.js', 'build', '--outDir', 'dist-e2e'],
  {
    stdio: 'inherit',
    env: {
      ...process.env,
      VITE_ACCOUNT_PROVIDER: 'local-api',
      VITE_SUPABASE_URL: '',
      VITE_SUPABASE_PUBLISHABLE_KEY: '',
    },
  },
);
if (result.status !== 0) process.exit(result.status || 1);
const cloud = spawnSync(
  process.execPath,
  ['node_modules/vite/bin/vite.js', 'build', '--outDir', 'dist-cloud-test'],
  {
    stdio: 'inherit',
    env: {
      ...process.env,
      VITE_ACCOUNT_PROVIDER: 'supabase',
      VITE_SUPABASE_URL: 'https://shiwei-test.supabase.co',
      VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test_client_key',
    },
  },
);
if (cloud.status !== 0) process.exit(cloud.status || 1);
