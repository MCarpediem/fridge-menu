import { getSupabase } from './supabase';
import { cloudUser, CloudAccountError, readCloudState, executeCloudCommand } from './cloud-account';
import type { AccountEnvelope } from './account-api';
let current: AccountEnvelope | undefined;
function authError(error: { message: string; status?: number; code?: string }): never {
  const message =
    error.code === 'invalid_credentials'
      ? '邮箱或密码不正确'
      : error.code === 'email_not_confirmed'
        ? '这个账号在旧注册流程中尚未激活。请切换到注册，使用原邮箱和密码再次提交。'
        : error.code === 'user_already_exists'
          ? '这个邮箱已经注册，请切换到登录。'
          : error.message;
  throw new CloudAccountError(message, error.status || 400);
}
async function user() {
  const client = getSupabase();
  const { data, error } = await client.auth.getSession();
  if (error) authError(error);
  if (!data.session) throw new CloudAccountError('请先登录', 401);
  return data.session.user;
}
export async function cloudRequest(path: string, data?: unknown): Promise<unknown> {
  const client = getSupabase();
  if (path === 'auth/session') {
    const { data, error } = await client.auth.getSession();
    if (error) authError(error);
    return { user: data.session ? cloudUser(data.session.user) : null };
  }
  if (path === 'auth/login' || path === 'auth/register') {
    const input = data as { username: string; password: string };
    const result =
      path === 'auth/register'
        ? await client.auth.signUp({
            email: input.username,
            password: input.password,
            options: { emailRedirectTo: `${location.origin}${import.meta.env.BASE_URL}` },
          })
        : await client.auth.signInWithPassword({ email: input.username, password: input.password });
    if (result.error) authError(result.error);
    if (!result.data.session)
      throw new CloudAccountError(
        path === 'auth/register'
          ? '注册尚未完成：账号服务未开启注册后直接登录，请联系管理员处理。'
          : '登录尚未完成，请稍后重试。',
        400,
      );
    current = await readCloudState(result.data.session.user.id, client);
    return { user: cloudUser(result.data.session.user), state: current };
  }
  if (path === 'auth/logout') {
    const { error } = await client.auth.signOut({ scope: 'local' });
    if (error) authError(error);
    current = undefined;
    return { ok: true };
  }
  if (path === 'auth/password') {
    const who = await user();
    const input = data as { currentPassword: string; newPassword: string };
    const check = await client.auth.signInWithPassword({
      email: who.email!,
      password: input.currentPassword,
    });
    if (check.error) authError(check.error);
    const result = await client.auth.updateUser({ password: input.newPassword });
    if (result.error) authError(result.error);
    const others = await client.auth.signOut({ scope: 'others' });
    if (others.error) authError(others.error);
    return { ok: true };
  }
  if (path === 'state') {
    const who = await user();
    current = await readCloudState(who.id, client);
    return current;
  }
  if (path === 'command') {
    const who = await user(),
      input = data as { version: number; command: string; args: unknown; requestId: string };
    if (!current) current = await readCloudState(who.id, client);
    if (current.version !== input.version)
      throw new CloudAccountError('其他设备已更新数据，已为你刷新，请核对后重试', 409);
    const result = await executeCloudCommand(
      current,
      who.id,
      input.command,
      input.args,
      input.requestId,
      client,
    );
    current = result.state;
    return result;
  }
  throw new CloudAccountError('账号接口不存在', 404);
}
