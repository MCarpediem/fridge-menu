const url = process.env.VITE_SUPABASE_URL,
  key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
if (!url || !key) {
  console.error(
    'Pages 登录版需要 VITE_SUPABASE_URL 和 VITE_SUPABASE_PUBLISHABLE_KEY。请在仓库 Actions secrets 中配置。',
  );
  process.exit(1);
}
if (!url.startsWith('https://')) throw Error('Supabase URL 必须使用 HTTPS');
if (key.startsWith('sb_secret_')) throw Error('禁止将 Supabase secret/service-role key 放进前端');
if (key.startsWith('eyJ')) {
  try {
    const payload = JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString());
    if (payload.role !== 'anon') throw Error('前端只允许 anon/publishable key');
  } catch {
    throw Error('Supabase 前端 key 必须是有效的 anon/publishable key');
  }
}
console.log('Pages 云端账号配置检查通过（未输出任何 key）。');
