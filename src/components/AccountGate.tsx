import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import {
  Cloud,
  KeyRound,
  LoaderCircle,
  LogOut,
  ShieldCheck,
  Sprout,
  UserRound,
} from 'lucide-react';
import {
  getAccountStatus,
  subscribeAccount,
  startAccount,
  signIn,
  signOut,
  refreshAccount,
  changePassword,
} from '../services/account-api';
import { cloudAccountMode, supabaseConfigured } from '../services/supabase';
export function useAccount() {
  return useSyncExternalStore(subscribeAccount, getAccountStatus);
}
export function AccountGate({ children }: { children: ReactNode }) {
  const account = useAccount();
  const [register, setRegister] = useState(false),
    [username, setUsername] = useState(''),
    [password, setPassword] = useState(''),
    [confirm, setConfirm] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [notice, setNotice] = useState('');
  useEffect(() => {
    void startAccount();
  }, []);
  useEffect(() => {
    if (!account.user) {
      setRegister(false);
      setUsername('');
      setPassword('');
      setConfirm('');
    }
  }, [account.user?.id]);
  useEffect(() => {
    if (!account.user) return;
    const refresh = () => {
      if (document.visibilityState === 'visible') void refreshAccount();
    };
    window.addEventListener('focus', refresh);
    const timer = setInterval(refresh, 15000);
    return () => {
      window.removeEventListener('focus', refresh);
      clearInterval(timer);
    };
  }, [account.user?.id]);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (register && password !== confirm) {
      setError('两次输入的密码不一致');
      return;
    }
    setBusy(true);
    try {
      const result = await signIn(username.trim(), password, register);
      if (result.confirmationRequired) {
        setNotice('注册邮件已发送。请先点击邮件中的验证链接，再回来登录。');
        setRegister(false);
      }
      setPassword('');
      setConfirm('');
    } catch (e) {
      setError(e instanceof Error ? e.message : '登录失败，请重试');
    } finally {
      setBusy(false);
    }
  }
  if (account.loading)
    return (
      <main className="account-loading">
        <LoaderCircle className="spin" size={26} />
        <p>正在连接你的拾味账号…</p>
      </main>
    );
  if (account.user) return <>{children}</>;
  return (
    <main className="account-landing">
      <section className="account-intro">
        <div className="brand">
          <span className="brand-mark">
            <Sprout size={28} />
          </span>
          <span>
            拾味<small>手边食材，日常好味</small>
          </span>
        </div>
        <p className="eyebrow">YOUR KITCHEN, WHEREVER YOU ARE</p>
        <h1>
          把喜欢的味道，
          <br />
          带到每一个日常。
        </h1>
        <p>
          登录后保存食材、整餐搭配和收藏。
          <br />
          换一台设备，也能接着安排下一餐。
        </p>
        <div className="account-promises">
          <span>
            <Cloud size={18} />
            账号保存，多设备同步
          </span>
          <span>
            <ShieldCheck size={18} />
            每个人拥有自己的食材与记录
          </span>
        </div>
      </section>
      <section className="panel login-panel">
        <div className="account-tabs">
          <button
            aria-pressed={!register}
            onClick={() => {
              setRegister(false);
              setError('');
            }}
          >
            登录
          </button>
          <button
            aria-pressed={register}
            onClick={() => {
              setRegister(true);
              setError('');
            }}
          >
            注册账号
          </button>
        </div>
        <h2>{register ? '给日常留一间小厨房' : '欢迎回到拾味'}</h2>
        <p>
          {register ? '创建一个账号，保存你的食材和好味道。' : '用账号登录，继续安排今天的一餐。'}
        </p>
        <form className="stack" onSubmit={submit}>
          <label>
            <span>
              <UserRound size={15} /> {cloudAccountMode ? '邮箱' : '用户名'}
            </span>
            <input
              autoComplete="username"
              type={cloudAccountMode ? 'email' : 'text'}
              name="username"
              aria-label={cloudAccountMode ? '邮箱' : '用户名'}
              required
              minLength={3}
              maxLength={cloudAccountMode ? 254 : 32}
              pattern={cloudAccountMode ? undefined : '[a-zA-Z0-9_]+'}
              placeholder={cloudAccountMode ? '输入你的邮箱' : '3–32 位字母、数字或下划线'}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
          </label>
          <label>
            <span>
              <KeyRound size={15} /> 密码
            </span>
            <input
              type="password"
              autoComplete={register ? 'new-password' : 'current-password'}
              name="password"
              aria-label="密码"
              required
              minLength={10}
              maxLength={128}
              placeholder="至少 10 位"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          {register && (
            <label>
              确认密码
              <input
                type="password"
                autoComplete="new-password"
                aria-label="确认密码"
                required
                minLength={10}
                maxLength={128}
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
              />
            </label>
          )}
          {notice && (
            <p className="notice" role="status">
              {notice}
            </p>
          )}
          {(error || account.error) && (
            <p className="error-message" role="alert">
              {error || account.error}
            </p>
          )}
          <button
            type="submit"
            className="primary full"
            disabled={busy || (cloudAccountMode && !supabaseConfigured)}
          >
            {busy ? (
              <>
                <LoaderCircle size={17} className="spin" />
                正在连接…
              </>
            ) : register ? (
              '创建账号并进入'
            ) : (
              '登录拾味'
            )}
          </button>
        </form>
        <p className="field-note">
          食材和记录保存在{cloudAccountMode ? ' Supabase 云端' : '账号服务'}，不再依赖本机数据库。
          {cloudAccountMode
            ? '注册后可能需要验证邮箱，请查看收件箱。'
            : '请妥善保存密码；当前尚未提供邮箱找回。'}
        </p>
      </section>
    </main>
  );
}
export function AccountPanel() {
  const account = useAccount();
  const [current, setCurrent] = useState(''),
    [next, setNext] = useState(''),
    [confirm, setConfirm] = useState(''),
    [editing, setEditing] = useState(false),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(''),
    [error, setError] = useState('');
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setMessage('');
    if (next !== confirm) {
      setError('两次输入的新密码不一致');
      return;
    }
    setBusy(true);
    try {
      await changePassword(current, next);
      setCurrent('');
      setNext('');
      setConfirm('');
      setEditing(false);
      setMessage('密码已更新，其他设备的登录已失效。');
    } catch (e) {
      setError(e instanceof Error ? e.message : '修改失败');
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel settings-panel account-panel">
      <h2>
        <UserRound size={21} />
        我的账号
      </h2>
      <strong className="account-username">{account.user?.username}</strong>
      <p>食材、收藏、偏好和做饭记录保存在你的账号中。登录同一个账号可以在其他设备继续使用。</p>
      <div className="account-actions">
        <button className="secondary" onClick={() => setEditing(!editing)}>
          <KeyRound size={16} />
          修改密码
        </button>
        <button
          className="secondary"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await signOut();
            } catch (e) {
              setError(e instanceof Error ? e.message : '退出失败，请重试');
            } finally {
              setBusy(false);
            }
          }}
        >
          <LogOut size={16} />
          退出登录
        </button>
      </div>
      {message && (
        <p className="notice" role="status">
          {message}
        </p>
      )}
      {error && (
        <p className="error-message" role="alert">
          {error}
        </p>
      )}
      {editing && (
        <form className="stack password-form" onSubmit={submit}>
          <label>
            当前密码
            <input
              required
              type="password"
              autoComplete="current-password"
              aria-label="当前密码"
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
            />
          </label>
          <label>
            新密码
            <input
              required
              type="password"
              autoComplete="new-password"
              minLength={10}
              maxLength={128}
              aria-label="新密码"
              value={next}
              onChange={(e) => setNext(e.target.value)}
            />
          </label>
          <label>
            确认新密码
            <input
              required
              type="password"
              autoComplete="new-password"
              minLength={10}
              maxLength={128}
              aria-label="确认新密码"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
          </label>
          <button className="primary" type="submit" disabled={busy}>
            保存新密码
          </button>
        </form>
      )}
    </section>
  );
}
