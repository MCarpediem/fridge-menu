import { spawn } from 'node:child_process';
const bin = process.execPath;
const api = spawn(bin, ['node_modules/tsx/dist/cli.mjs', 'watch', 'server/index.ts'], {
  stdio: 'inherit',
  env: process.env,
});
const web = spawn(
  bin,
  ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', ...process.argv.slice(2)],
  { stdio: 'inherit', env: {...process.env,VITE_ACCOUNT_PROVIDER:'local-api'} },
);
let closing = false;
function stop() {
  if (closing) return;
  closing = true;
  api.kill();
  web.kill();
}
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
api.on('exit', () => {
  stop();
  process.exitCode = 1;
});
web.on('exit', () => {
  stop();
});
