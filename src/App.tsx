import { Component, useEffect, useRef, useState, type ReactNode } from 'react';
import { HashRouter, NavLink, Route, Routes, Link, useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ArrowDownToLine,
  ArrowRight,
  BookOpen,
  Check,
  ChefHat,
  ChevronRight,
  CircleHelp,
  Clock3,
  CookingPot,
  Heart,
  History,
  Leaf,
  LoaderCircle,
  PackageOpen,
  Plus,
  Refrigerator,
  Search,
  Settings2,
  ShieldCheck,
  Sparkles,
  Sprout,
  Trash2,
  Undo2,
  Upload,
  X,
} from 'lucide-react';
import { db, initializeDatabase } from './db/database';
import { AccountGate, AccountPanel, useAccount } from './components/AccountGate';
import { refreshAccount, settleAccountWrites } from './services/account-api';
import {
  categories,
  catalogVersion,
  ingredientMap,
  selectableIngredients,
  recipes,
  recipeMap,
  searchIngredients,
} from './data/catalog';
import { conditionsSchema } from './data/schema';
import { evaluate, recommend, replaceDish, type Recommendation } from './domain/engine';
import {
  defaults,
  grams,
  localDate,
  type Conditions,
  type Favorite,
  type Lot,
  type Menu,
  type Plan,
} from './domain/types';
import {
  clearData,
  createPlan,
  deleteLot,
  deleteIngredientLots,
  resetInventory,
  restoreRemovedInventory,
  removeFavorite,
  exportBackup,
  favorite,
  loadDemo,
  parseBackup,
  replaceBackup,
  saveSettings,
  mapCustomIngredient,
  undoCompletion,
  type Backup,
} from './services/storage';
import { ConditionsForm } from './components/ConditionsForm';
import { Modal } from './components/Modal';
import { MenuCard } from './components/MenuCard';
import { MenuDetail } from './components/MenuDetail';
import { LotEditor } from './components/LotEditor';
import { Completion } from './components/Completion';
import styles from './styles/App.module.css';
import type { RecipeMode, RoughIngredient, RoughMeal } from './domain/source-types';
import { saveMode, useInventoryForRough } from './services/rough';
import { ModeSwitcher } from './components/ModeSwitcher';
import { RoughHome } from './pages/RoughHome';
import { RoughPlanPage, RoughSaved, SourceLibrary, SourceRecipePage } from './pages/SourceLibrary';
import { sourceRecipes } from './domain/retrieval';
import { FineEmptyState } from './components/FineEmptyState';
import { recommendAsync } from './services/recommend';

type Action = (work: () => Promise<unknown>, success?: string) => Promise<boolean>;
interface State {
  lots: Lot[];
  favorites: Favorite[];
  plans: Plan[];
  epoch: number;
  conditions: Conditions;
  setConditions: (c: Conditions) => void;
  action: Action;
  notify: (s: string) => void;
  storageError?: string;
  mode: RecipeMode;
  roughIngredients: RoughIngredient[];
  roughMeals: RoughMeal[];
}
const navItems = [
  { to: '/', label: '今日灵感', icon: CookingPot },
  { to: '/inventory', label: '我的食材', icon: Refrigerator },
  { to: '/recipes', label: '菜谱库', icon: BookOpen },
  { to: '/favorites', label: '收藏', icon: Heart },
  { to: '/settings', label: '设置', icon: Settings2 },
];
export default function App() {
  return (
    <ErrorBoundary>
      <AccountGate>
        <HashRouter>
          <Shell />
        </HashRouter>
      </AccountGate>
    </ErrorBoundary>
  );
}
class ErrorBoundary extends Component<{ children: ReactNode }, { error: boolean }> {
  state = { error: false };
  static getDerivedStateFromError() {
    return { error: true };
  }
  render() {
    return this.state.error ? (
      <main className="fatal">
        <h1>页面暂时遇到问题</h1>
        <p>已确认保存的记录在账号服务中。请刷新重试。</p>
        <button onClick={() => location.reload()}>重新加载</button>
      </main>
    ) : (
      this.props.children
    );
  }
}
function Shell() {
  const [conditions, setConditions] = useState<Conditions>(defaults),
    [toast, setToast] = useState(''),
    [add, setAdd] = useState(false),
    [editing, setEditing] = useState<Lot | undefined>(),
    [help, setHelp] = useState(false);
  const initialized = useRef(false);
  const lastSavedPreferences = useRef<Conditions>(defaults);
  const account = useAccount();
  const [startupError, setStartupError] = useState('');
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let active = true;
    initializeDatabase()
      .then(() => {
        if (active) {
          setReady(true);
        }
      })
      .catch(() => {
        if (active) setStartupError('账号数据加载失败，请重新登录或刷新。');
      });
    return () => {
      active = false;
    };
  }, []);
  const queried = useLiveQuery(async () => {
    if (!ready) return undefined;
    try {
      return await db.transaction('r', db.tables, async () => ({
        lots: await db.inventoryLots.toArray(),
        favorites: await db.favorites.toArray(),
        plans: await db.mealPlans.orderBy('createdAt').reverse().toArray(),
        settings: await db.settings.get('preferences'),
        epoch: (await db.meta.get('dataEpoch'))?.value || 0,
        mode: ((await db.meta.get('uiMode'))?.value === 1 ? 'fine' : 'rough') as RecipeMode,
        roughIngredients: await db.roughIngredients.toArray(),
        roughMeals: await db.roughMeals.orderBy('createdAt').reverse().toArray(),
        error: '',
      }));
    } catch {
      return {
        lots: [] as Lot[],
        favorites: [] as Favorite[],
        plans: [] as Plan[],
        settings: undefined,
        epoch: 0,
        mode: 'rough' as RecipeMode,
        roughIngredients: [] as RoughIngredient[],
        roughMeals: [] as RoughMeal[],
        error: '账号数据读取失败，请刷新后重试。',
      };
    }
  }, [ready]);
  const data =
    queried ||
    (startupError
      ? {
          lots: [] as Lot[],
          favorites: [] as Favorite[],
          plans: [] as Plan[],
          settings: undefined,
          epoch: 0,
          mode: 'rough' as RecipeMode,
          roughIngredients: [] as RoughIngredient[],
          roughMeals: [] as RoughMeal[],
          error: startupError,
        }
      : undefined);
  useEffect(() => {
    if (data && !initialized.current) {
      initialized.current = true;
      if (data.settings) setConditions(data.settings);
      lastSavedPreferences.current = data.settings || defaults;
    } else if (data) {
      const saved = data.settings || defaults;
      if (
        JSON.stringify(conditions) === JSON.stringify(lastSavedPreferences.current) &&
        JSON.stringify(saved) !== JSON.stringify(lastSavedPreferences.current)
      )
        setConditions(saved);
      lastSavedPreferences.current = saved;
    }
  }, [data]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 6000);
    return () => clearTimeout(t);
  }, [toast]);
  const action: Action = async (work, success) => {
    try {
      await work();
      if (success) setToast(success);
      return true;
    } catch (e) {
      setToast(e instanceof Error ? e.message : '操作未能保存，请重试');
      return false;
    }
  };
  const shared: State = {
    lots: data?.lots || [],
    favorites: data?.favorites || [],
    plans: data?.plans || [],
    epoch: data?.epoch || 0,
    conditions,
    setConditions,
    action,
    notify: setToast,
    storageError: data?.error,
    mode: data?.mode || 'rough',
    roughIngredients: data?.roughIngredients || [],
    roughMeals: data?.roughMeals || [],
  };
  return (
    <div
      className={styles.app}
      onClickCapture={(e) => {
        const target = (e.target as Element).closest('button,a') as HTMLElement | null;
        target?.focus({ preventScroll: true });
      }}
    >
      <header className="site-header">
        <Link to="/" className="brand">
          <span className="brand-mark">
            <Sprout size={26} />
          </span>
          <span>
            拾味<small>手边食材，日常好味</small>
          </span>
        </Link>
        <nav className="desktop-nav" aria-label="主导航">
          {navItems.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.to === '/'}>
              <n.icon size={18} />
              {n.label}
            </NavLink>
          ))}
        </nav>
        <button className="help-button" onClick={() => setHelp(true)} aria-label="使用说明">
          <CircleHelp size={20} />
          <span>使用说明</span>
        </button>
      </header>
      <div className="demo-strip">
        <span className="demo-dot" />
        {shared.mode === 'rough'
          ? '菜谱保留原文出处 · 分量自行核对'
          : '开发演示配方 · 热量与用时估值待核验'}
        <span className="offline-label">
          <ShieldCheck size={13} />
          {account.syncing ? '正在保存到账号…' : `账号 · ${account.user?.username || ''}`}
        </span>
      </div>
      {account.error && (
        <div className="account-sync-banner" role="alert">
          <span>{account.error}</span>
          <button className="secondary" onClick={() => void refreshAccount()}>
            重新同步
          </button>
        </div>
      )}
      {data?.error && (
        <div className="storage-error" role="alert">
          {data.error}
          <button onClick={() => location.reload()}>重新加载</button>
        </div>
      )}
      <main className="main-content">
        {data && (
          <ModeSwitcher mode={shared.mode} onChange={(mode) => action(() => saveMode(mode))} />
        )}
        {!data ? (
          <div className="empty-state">
            <LoaderCircle className="spin" />
            正在打开你的厨房…
          </div>
        ) : (
          <Routes>
            <Route
              path="/"
              element={
                <Home
                  {...shared}
                  onAdd={() => {
                    setEditing(undefined);
                    setAdd(true);
                  }}
                />
              }
            />
            <Route
              path="/inventory"
              element={
                <Inventory
                  {...shared}
                  onAdd={() => {
                    setEditing(undefined);
                    setAdd(true);
                  }}
                  onEdit={(lot) => {
                    setEditing(lot);
                    setAdd(true);
                  }}
                />
              }
            />
            <Route path="/favorites" element={<Saved {...shared} />} />
            <Route
              path="/recipes"
              element={
                <SourceLibrary
                  selected={shared.roughIngredients}
                  favorites={shared.favorites}
                  action={action}
                />
              }
            />
            <Route
              path="/recipes/:id"
              element={<SourceRecipePage favorites={shared.favorites} action={action} />}
            />
            <Route
              path="/rough-plans/:id"
              element={<RoughPlanPage plans={shared.roughMeals} action={action} />}
            />
            <Route path="/settings" element={<SettingsPage {...shared} />} />
            <Route path="/plans/:id" element={<PlanPage {...shared} />} />
            <Route
              path="*"
              element={
                <div className="empty-state">
                  <h1>这页走丢了</h1>
                  <Link to="/" className="primary">
                    回到拾味
                  </Link>
                </div>
              }
            />
          </Routes>
        )}
      </main>
      <footer className="site-footer">
        <span>
          <Leaf size={14} /> 食材不浪费，日子有滋味
        </span>
        <span>账号保存 · 登录同一账号，可在其他设备继续使用</span>
      </footer>
      <nav className="mobile-nav" aria-label="手机主导航">
        {navItems.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.to === '/'}>
            <n.icon size={21} />
            <span>{n.label}</span>
          </NavLink>
        ))}
      </nav>
      {toast && (
        <div className="toast" role="status">
          <span>{toast}</span>
          <button aria-label="关闭提示" onClick={() => setToast('')}>
            <X size={17} />
          </button>
        </div>
      )}
      {add && (
        <LotEditor
          key={editing?.id || 'new'}
          lot={editing}
          onClose={() => setAdd(false)}
          onSaved={() => setToast('食材已保存到账号')}
        />
      )}{' '}
      {help && (
        <Modal title="从冰箱出发，好好吃一餐" onClose={() => setHelp(false)}>
          <div className="stack">
            <p>
              ① 粗略菜谱：点选食材和用餐人数，按人数搭配一餐，也能自己调整菜数；不用设置分量和热量。
            </p>
            <p>② 精细菜谱：记录库存分量，按人数、热量和时间搭配整餐，完成时核对用量后扣库存。</p>
            <p>
              ③「菜谱库」收录 {sourceRecipes.length} 道 HowToCook
              菜谱，可查具体配料、操作步骤和固定版本原文。不是模型现场生成。
            </p>
            <p className="notice">
              本版本为开发演示，内置 {recipes.length} 道待审核菜谱、{selectableIngredients.length}{' '}
              项食材。能量与用时为未核验估值，不作为营养处方或正式可信数据。
            </p>
            <p>
              食材、收藏和记录通过网络保存到你的账号。退出后当前页面的数据会清除，重新登录可恢复。
            </p>
            <p>需要网络连接读取和保存账号数据；断网操作会明确提示保存失败。</p>
          </div>
        </Modal>
      )}
    </div>
  );
}
function Home(s: State & { onAdd: () => void }) {
  return s.mode === 'rough' ? (
    <RoughHome
      selected={s.roughIngredients}
      lots={s.lots}
      favorites={s.favorites}
      action={s.action}
      storageError={s.storageError}
      conditions={s.conditions}
      onConditionsChange={s.setConditions}
    />
  ) : (
    <FineHome {...s} />
  );
}
function FineHome(s: State & { onAdd: () => void }) {
  const account = useAccount();
  const { conditions: c, lots, epoch } = s;
  const [showAllIngredients, setShowAllIngredients] = useState(false),
    [inventoryBusy, setInventoryBusy] = useState(false),
    [removed, setRemoved] = useState<{ lots: Lot[]; epoch: number; label: string }>();
  const groupedLots = new Map<string, Lot[]>();
  for (const lot of lots) {
    const key =
      lot.ingredientId !== null ? `standard:${lot.ingredientId}` : `custom:${lot.customName}`;
    groupedLots.set(key, [...(groupedLots.get(key) || []), lot]);
  }
  const ingredientGroups = [...groupedLots.values()].filter((group) =>
    group.some((l) => l.quantityGrams !== 0),
  );
  const [result, setResult] = useState<Recommendation>(),
    [busy, setBusy] = useState(false),
    [selected, setSelected] = useState<Menu>(),
    [seen, setSeen] = useState<string[]>([]),
    [resultKey, setResultKey] = useState(''),
    [resultEpoch, setResultEpoch] = useState(-1);
  const resultRef = useRef<HTMLDivElement>(null),
    navigate = useNavigate();
  const recentStart = new Date();
  recentStart.setHours(0, 0, 0, 0);
  recentStart.setDate(recentStart.getDate() - 6);
  const recent = s.plans
    .filter(
      (p) =>
        p.status === 'completed' &&
        p.completedAt &&
        Date.parse(p.completedAt) >= recentStart.getTime(),
    )
    .flatMap((p) => p.snapshot.recipes.map((r) => r.id));
  const stale =
    !!result &&
    (resultKey !== JSON.stringify(c) ||
      resultEpoch !== epoch ||
      result.menus.some((m) => m.epoch !== epoch || m.catalogVersion !== catalogVersion));
  const count = ingredientGroups.length;
  const soon = soonLots(lots);
  function generate(next = false, override?: Conditions) {
    const active = override || c;
    const valid = conditionsSchema.safeParse(active);
    if (!valid.success) {
      s.notify(valid.error.issues[0].message);
      return;
    }
    if (!lots.length && !active.allowShopping && !active.pantry.length) {
      s.notify('先添加家里已有的食材，或者主动允许补买');
      return;
    }
    setBusy(true);
    setTimeout(async () => {
      try {
        await settleAccountWrites();
        const latest = await db.transaction('r', [db.inventoryLots, db.meta], async () => ({
          lots: await db.inventoryLots.toArray(),
          epoch: (await db.meta.get('dataEpoch'))?.value || 0,
        }));
        const skip = next && !stale ? seen : [];
        const nextResult = await recommendAsync(active, latest.lots, latest.epoch, {
          skip,
          recent,
        });
        setResult(nextResult);
        setResultKey(JSON.stringify(active));
        setResultEpoch(latest.epoch);
        setSeen([...skip, ...nextResult.menus.map((m) => m.id)]);
        if (nextResult.total && !nextResult.menus.length)
          s.notify('符合条件的菜单已经全部展示，可以修改条件重新推荐');
        setTimeout(
          () => resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
          30,
        );
      } catch (e) {
        s.notify(e instanceof Error ? e.message : '推荐失败，请重试');
      } finally {
        setBusy(false);
      }
    }, 30);
  }
  async function removeInventory(group?: Lot[]) {
    if (inventoryBusy) return;
    setInventoryBusy(true);
    try {
      await s.action(async () => {
        const snapshot = group
          ? await deleteIngredientLots(
              group[0].ingredientId,
              group[0].customName,
              group.map(({ id, revision }) => ({ id, revision })),
            )
          : await resetInventory(lots.map(({ id, revision }) => ({ id, revision })));
        setRemoved({
          ...snapshot,
          label: group
            ? `已移除${ingredientMap[group[0].ingredientId || '']?.name || group[0].customName}`
            : '已重置冰箱食材',
        });
        if (!group) {
          setResult(undefined);
          setSelected(undefined);
          setSeen([]);
          setShowAllIngredients(false);
        }
      });
    } finally {
      setInventoryBusy(false);
    }
  }
  async function plan(m: Menu) {
    await s.action(async () => {
      const p = await createPlan(m, c);
      navigate(`/plans/${p.id}`);
    }, '菜单已保存为计划，还没有扣减库存');
  }
  async function replace(m: Menu, id: string) {
    setBusy(true);
    let r: Recommendation;
    try {
      r = await recommendAsync(c, lots, epoch, {
        locked: m.recipes.filter((r) => r.id !== id).map((r) => r.id),
        source: recipes.filter((r) => r.id !== id),
        skip: [m.id],
      });
    } catch (error) {
      s.notify(error instanceof Error ? error.message : '换菜失败');
      return;
    } finally {
      setBusy(false);
    }
    if (!r.menus.length) {
      s.notify('没有满足全部条件的替换项，已保留原菜单。可以主动调整时间、热量或补买条件。');
      return;
    }
    setResult(
      result
        ? { ...result, menus: result.menus.map((x) => (x.id === m.id ? r.menus[0] : x)) }
        : undefined,
    );
    s.notify('已按整餐重新核对热量、时间与库存');
  }
  function roughFromInventory() {
    s.action(async () => {
      await useInventoryForRough();
      navigate('/', { state: { recommendRoughFromInventory: true } });
    }, '已带入库存名称，精细库存和数量保持原样');
  }
  return (
    <>
      <section className="hero">
        <div>
          <p className="eyebrow">
            <span /> EVERYDAY, A LITTLE BETTER
          </p>
          <h1>
            拾味<span>，</span>
            <br className="mobile-break" />
            让冰箱给点灵感。
          </h1>
          <p className="hero-description">
            用手边的食材，搭配刚刚好的一餐。
            <br className="mobile-break" />
            少一点纠结，多一点好好吃饭。
          </p>
          <div className="hero-tags">
            <span>
              <Check size={14} />
              现有食材优先
            </span>
            <span>
              <Check size={14} />
              热量时间可控
            </span>
            <span>
              <Check size={14} />
              账号同步保存
            </span>
          </div>
        </div>
        <div className="hero-illustration" aria-hidden="true">
          <span className="floating-leaf leaf-one">✦</span>
          <span className="floating-leaf leaf-two">✧</span>
          <div className="bowl-shadow" />
          <div className="veggie v1" />
          <div className="veggie v2" />
          <div className="veggie v3" />
          <div className="veggie v4" />
          <div className="tomato-illustration" />
          <div className="bowl-rim" />
          <div className="bowl-body" />
          <span className="illustration-caption">一餐一饭，皆是日常的小确幸</span>
        </div>
      </section>
      <div className="home-grid">
        <section className="panel selection-panel">
          <div className="panel-heading">
            <span className="section-icon">
              <SlidersIcon />
            </span>
            <div>
              <h2>给这餐设个小目标</h2>
              <p>告诉我你的想法，剩下的交给菜单</p>
            </div>
            <span className="step-label">01 / 搭配条件</span>
          </div>
          <ConditionsForm value={c} onChange={s.setConditions} />
          <button
            className="primary recommend-button"
            onClick={() => generate()}
            disabled={
              busy ||
              account.syncing ||
              !!s.storageError ||
              (!lots.length && !c.allowShopping && !c.pantry.length)
            }
          >
            {busy ? <LoaderCircle size={19} className="spin" /> : <Sparkles size={19} />}{' '}
            {busy ? '正在搭配这一餐…' : '推荐今天的菜单'}
            <ArrowRight size={19} />
          </button>
          <p className="button-note">按整餐计算，包含主食、食用油和调料</p>
        </section>
        <aside className="home-aside">
          <section className="panel fridge-panel">
            <div className="aside-heading">
              <h2>
                <Refrigerator size={20} />
                我的冰箱
              </h2>
              <div className="fridge-heading-actions">
                {lots.length > 0 && (
                  <button
                    type="button"
                    className="text-button"
                    disabled={inventoryBusy || account.syncing || !!s.storageError}
                    onClick={() => void removeInventory()}
                  >
                    <Undo2 size={14} />
                    重置食材
                  </button>
                )}
                <Link to="/inventory">
                  管理 <ChevronRight size={16} />
                </Link>
              </div>
            </div>
            {removed && (
              <div className="fridge-undo" role="status">
                <span>{removed.label}</span>
                <button
                  className="text-button"
                  disabled={inventoryBusy || account.syncing || removed.epoch !== epoch}
                  onClick={async () => {
                    setInventoryBusy(true);
                    try {
                      if (
                        await s.action(
                          () => restoreRemovedInventory(removed.lots, removed.epoch),
                          '食材已恢复',
                        )
                      )
                        setRemoved(undefined);
                    } finally {
                      setInventoryBusy(false);
                    }
                  }}
                >
                  撤销
                </button>
              </div>
            )}
            {count ? (
              <>
                <div className="inventory-count">
                  <strong>{count}</strong>
                  <span>种食材，等着变好吃</span>
                </div>
                <div className="fridge-tags">
                  {ingredientGroups.slice(0, showAllIngredients ? undefined : 8).map((group) => {
                    const first = group[0],
                      name = ingredientMap[first.ingredientId || '']?.name || first.customName;
                    return (
                      <span key={first.ingredientId ?? `custom:${first.customName}`}>
                        {name}
                        <button
                          type="button"
                          className="fridge-remove"
                          aria-label={`移除${name}`}
                          disabled={inventoryBusy || account.syncing || !!s.storageError}
                          onClick={() => void removeInventory(group)}
                        >
                          <X size={14} />
                        </button>
                      </span>
                    );
                  })}
                  {count > 8 && (
                    <button
                      className="fridge-expand"
                      type="button"
                      onClick={() => setShowAllIngredients(!showAllIngredients)}
                    >
                      {showAllIngredients ? '收起' : `展开其余 ${count - 8} 种`}
                    </button>
                  )}
                </div>
                {soon.length > 0 && (
                  <div className="soon-note">
                    <Clock3 size={16} />
                    <span>
                      <strong>
                        {soon
                          .map((l) => ingredientMap[l.ingredientId!]?.name || l.customName)
                          .join('、')}
                      </strong>
                      <br />
                      计划近期使用，优先安排一下
                    </span>
                  </div>
                )}
                <button className="secondary full" onClick={s.onAdd}>
                  <Plus size={17} />
                  再添一种食材
                </button>
                <button className="text-button full" onClick={roughFromInventory}>
                  带这份库存去粗略搭配 <ArrowRight size={14} />
                </button>
              </>
            ) : (
              <div className="fridge-empty">
                <span className="empty-fridge">
                  <Refrigerator size={36} strokeWidth={1.3} />
                </span>
                <h3>先看看家里有什么</h3>
                <p>
                  录入几样食材，
                  <br />
                  今天的一餐就有了头绪。
                </p>
                <button className="secondary full" onClick={s.onAdd}>
                  <Plus size={17} />
                  添加我的食材
                </button>
                <button
                  className="text-button"
                  onClick={() => s.action(() => loadDemo(), '已加载演示食材，可随时编辑或清空')}
                >
                  先用演示食材试试看 <ArrowRight size={14} />
                </button>
              </div>
            )}
          </section>
          <section className="kitchen-note">
            <span className="note-icon">
              <Leaf size={24} />
            </span>
            <p className="eyebrow">厨房里的小提醒</p>
            <h3>
              不必丰盛，
              <br />
              合适就很好。
            </h3>
            <p>
              一份主食，一两道家常菜。
              <br />
              把现有的食材用好，
              <br />
              就是认真对待今天。
            </p>
            <div className="note-decoration" aria-hidden="true">
              ✳
            </div>
          </section>
          <div className="privacy-note">
            <ShieldCheck size={19} />
            <p>
              你的厨房，只属于你<small>登录保存，跨设备继续使用</small>
            </p>
          </div>
        </aside>
      </div>
      <section className="results-section" ref={resultRef}>
        <div className="section-title">
          <div>
            <p className="eyebrow">YOUR NEXT GOOD MEAL</p>
            <h2>{result ? '为你搭配的今日菜单' : '好好吃饭，从这一餐开始'}</h2>
          </div>
          {result && (
            <button className="secondary" disabled={busy || stale} onClick={() => generate(true)}>
              再推荐一组 <ArrowRight size={16} />
            </button>
          )}
        </div>
        {stale && (
          <div className="notice stale-notice" role="status">
            条件或库存已修改，请重新推荐。<button onClick={() => generate()}>重新推荐</button>
          </div>
        )}
        {!result ? (
          <div className="result-placeholder">
            <div className="placeholder-icons">
              <span>🥬</span>
              <span>+</span>
              <span>🍳</span>
              <span>=</span>
              <span>🍱</span>
            </div>
            <h3>冰箱里的一点食材，也能有很多可能</h3>
            <p>
              选好条件，点击「推荐今天的菜单」
              <br />
              最多三套实际可做的搭配，会在这里等你
            </p>
            <div className="placeholder-steps">
              <span>
                <i>1</i>看看现有食材
              </span>
              <ChevronRight size={14} />
              <span>
                <i>2</i>选好用餐条件
              </span>
              <ChevronRight size={14} />
              <span>
                <i>3</i>挑一套去做饭
              </span>
            </div>
          </div>
        ) : result.menus.length ? (
          <>
            <p className="field-note results-note">
              共找到 {result.total} 套满足条件的组合 · 估算值未经人工核验，供开发试用
            </p>
            <div className="menu-grid">
              {result.menus.map((m, i) => (
                <MenuCard
                  key={m.id}
                  menu={m}
                  index={i}
                  stale={stale || busy}
                  saved={s.favorites.some((f) => f.id === `${m.id}:${m.servings}`)}
                  onDetail={() => setSelected(m)}
                  onPlan={() => plan(m)}
                  onFavorite={() => s.action(() => favorite(m), '收藏已更新')}
                  onReplace={(id) => replace(m, id)}
                />
              ))}
            </div>
          </>
        ) : stale ? (
          <div className="panel pending-fine-result">
            <h3>条件已修改，等待重新计算</h3>
            <p>上一次没有结果的结论已失效。点击「重新推荐」后，按最新库存和条件重新检查。</p>
            <button className="primary" disabled={busy} onClick={() => generate()}>
              按最新条件重新推荐
            </button>
            <button className="text-button full" onClick={roughFromInventory}>
              用这份库存粗略搭配 <ArrowRight size={14} />
            </button>
          </div>
        ) : (
          <FineEmptyState
            result={result}
            conditions={c}
            lots={lots}
            onChange={s.setConditions}
            onDetail={setSelected}
            onAdd={s.onAdd}
            onRough={roughFromInventory}
            onExclude={(id) => {
              const next = { ...c, excluded: [...new Set([...c.excluded, id])] };
              s.setConditions(next);
              generate(false, next);
            }}
            onMapCustom={(name, id) =>
              s.action(
                () =>
                  mapCustomIngredient(
                    name,
                    id,
                    lots
                      .filter((l) => l.ingredientId === null && l.customName === name)
                      .map((l) => ({ id: l.id, revision: l.revision })),
                  ),
                `已关联${ingredientMap[id].name}，原数量和日期保持原样`,
              )
            }
          />
        )}
      </section>
      {selected && (
        <Modal
          title={selected.recipes.map((r) => r.name).join(' + ')}
          onClose={() => setSelected(undefined)}
          wide
        >
          <MenuDetail menu={selected} />
        </Modal>
      )}
    </>
  );
}
function SlidersIcon() {
  return <ChefHat size={23} />;
}
function soonLots(lots: Lot[]) {
  const d = new Date();
  d.setDate(d.getDate() + 2);
  return lots.filter(
    (l) =>
      l.quantityGrams !== 0 &&
      l.plannedUseDate &&
      l.plannedUseDate >= localDate() &&
      l.plannedUseDate <= localDate(d),
  );
}
function PageTitle({
  eyebrow,
  title,
  description,
  children,
}: {
  eyebrow: string;
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <div className="page-title">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {children}
    </div>
  );
}
function Inventory(s: State & { onAdd: () => void; onEdit: (lot: Lot) => void }) {
  return s.mode === 'rough' ? (
    <RoughHome
      selected={s.roughIngredients}
      lots={s.lots}
      favorites={s.favorites}
      action={s.action}
      storageError={s.storageError}
      conditions={s.conditions}
      onConditionsChange={s.setConditions}
      inventory
    />
  ) : (
    <FineInventory {...s} />
  );
}
function FineInventory(s: State & { onAdd: () => void; onEdit: (lot: Lot) => void }) {
  const [query, setQuery] = useState(''),
    [category, setCategory] = useState('全部'),
    [deleting, setDeleting] = useState<Lot>();
  const searchIds = searchIngredients(query).map((i) => i.id);
  const filtered = s.lots.filter(
    (l) =>
      (!query ||
        (l.ingredientId ? searchIds.includes(l.ingredientId) : l.customName.includes(query))) &&
      (category === '全部' ||
        (l.ingredientId ? ingredientMap[l.ingredientId]?.category : '其他') === category),
  );
  const grouped = filtered.reduce<Record<string, Lot[]>>((groups, l) => {
    const key = l.ingredientId || `custom:${l.customName}`;
    (groups[key] ??= []).push(l);
    return groups;
  }, {});
  const expired = s.lots.filter(
    (l) => l.plannedUseDate && l.plannedUseDate < localDate() && l.quantityGrams !== 0,
  );
  return (
    <>
      <PageTitle
        eyebrow="A LITTLE ORDER IN YOUR KITCHEN"
        title="我的食材"
        description="记下厨房里的小小储备，让每样食材都有好去处。"
      >
        <button className="primary" onClick={s.onAdd}>
          <Plus size={18} />
          添加食材
        </button>
      </PageTitle>
      {expired.length > 0 && (
        <p className="notice">
          有 {expired.length}{' '}
          批食材已过计划使用日期，暂不参与推荐。请自行检查食材后编辑日期；此提醒不判断食品安全。
        </p>
      )}
      <section className="panel inventory-toolbar">
        <label className="search-box">
          <Search size={18} />
          <input
            aria-label="搜索库存"
            placeholder="搜索食材名称或别名"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <div className="chips category-chips">
          {['全部', ...categories].map((c) => (
            <button aria-pressed={category === c} key={c} onClick={() => setCategory(c)}>
              {c}
            </button>
          ))}
        </div>
      </section>
      {!filtered.length ? (
        <div className="empty-state">
          <Refrigerator size={44} strokeWidth={1.3} />
          <h2>{s.lots.length ? '没有找到这类食材' : '冰箱的故事，从第一样食材开始'}</h2>
          <p>
            {s.lots.length
              ? '换个关键词，或看看其他分类。'
              : '数量不确定也没关系，可以先记为「未知」。'}
          </p>
          <button className="primary" onClick={s.onAdd}>
            <Plus size={17} />
            添加食材
          </button>
          {!s.lots.length && (
            <button
              className="text-button"
              onClick={() => s.action(() => loadDemo(), '演示食材已加入')}
            >
              主动加载演示食材
            </button>
          )}
        </div>
      ) : (
        <div className="inventory-grid">
          {Object.entries(grouped).map(([id, group]) => {
            const lots = group!,
              i = ingredientMap[id],
              known = lots.reduce((v, l) => v + (l.quantityGrams || 0), 0),
              unknown = lots.some((l) => l.quantityGrams === null);
            return (
              <article className="panel ingredient-card" key={id}>
                <div className="ingredient-card-title">
                  <span className={`ingredient-symbol cat-${i?.category || '其他'}`}>
                    {i?.category === '肉禽'
                      ? '🥩'
                      : i?.category === '主食'
                        ? '🍚'
                        : i?.category === '蛋奶豆'
                          ? '🥚'
                          : i?.category === '调味品'
                            ? '🧂'
                            : i?.category === '水产'
                              ? '🦐'
                              : '🥬'}
                  </span>
                  <div>
                    <h3>{i?.name || lots[0].customName}</h3>
                    <span>
                      {i?.category || '自定义 · 不参与推荐'}
                      {i?.state === 'cooked' ? ' · 熟重' : ''}
                    </span>
                  </div>
                  <strong>
                    {unknown ? (known ? `${grams(known)} + 未知` : '数量未知') : grams(known)}
                  </strong>
                </div>
                <div className="lot-list">
                  {lots.map((l) => (
                    <div className="lot-row" key={l.id}>
                      <div>
                        <span>
                          {l.quantityGrams === null ? '未知数量' : grams(l.quantityGrams)}
                        </span>
                        <small
                          className={
                            l.plannedUseDate && l.plannedUseDate < localDate() ? 'expired' : ''
                          }
                        >
                          {l.plannedUseDate
                            ? `${l.plannedUseDate} 计划使用${l.plannedUseDate < localDate() ? ' · 已过日期' : ''}`
                            : '未设使用日期'}
                        </small>
                      </div>
                      <button onClick={() => s.onEdit(l)}>编辑</button>
                      <button
                        className="icon-button"
                        aria-label={`删除${i?.name || l.customName}批次`}
                        onClick={() => setDeleting(l)}
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  ))}
                </div>
              </article>
            );
          })}
        </div>
      )}
      {deleting && (
        <Modal title="删除这个食材批次？" onClose={() => setDeleting(undefined)}>
          <p>这会移除该批次，已有菜单需要重新校验。</p>
          <div className="modal-actions">
            <button className="secondary" onClick={() => setDeleting(undefined)}>
              保留
            </button>
            <button
              className="danger"
              onClick={async () => {
                if (await s.action(() => deleteLot(deleting.id), '食材批次已删除'))
                  setDeleting(undefined);
              }}
            >
              确认删除
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
function Saved(s: State) {
  return s.mode === 'rough' ? (
    <RoughSaved favorites={s.favorites} plans={s.roughMeals} action={s.action} />
  ) : (
    <FineSaved {...s} favorites={s.favorites.filter((f) => !f.sourceRecipe && !f.sourceMenu)} />
  );
}
function FineSaved(s: State) {
  const [tab, setTab] = useState('favorites'),
    [detail, setDetail] = useState<Menu>();
  const navigate = useNavigate();
  async function reuse(ids: string[], servings: number) {
    const rs = ids.map((id) => recipeMap[id]);
    if (rs.some((r) => !r)) {
      s.notify('部分菜谱已不在当前版本中，请重新推荐');
      return;
    }
    const c = { ...s.conditions, servings };
    const r = evaluate(rs, c, s.lots, s.epoch);
    if (r.errors.length) {
      s.notify(`当前条件暂不满足：${r.errors.join('、')}，请回首页调整后推荐`);
      setDetail(r.menu);
      return;
    }
    s.setConditions(c);
    await s.action(async () => {
      const p = await createPlan(r.menu, c);
      navigate(`/plans/${p.id}`);
    }, '已按当前库存重新校验并保存新计划');
  }
  return (
    <>
      <PageTitle
        eyebrow="THE MEALS YOU WANT TO REMEMBER"
        title="留住喜欢的味道"
        description="收藏一套好搭配，下次吃饭少一份纠结。"
      />
      <div className="tabs">
        <button aria-pressed={tab === 'favorites'} onClick={() => setTab('favorites')}>
          <Heart size={17} />
          我的收藏 <span>{s.favorites.length}</span>
        </button>
        <button aria-pressed={tab === 'history'} onClick={() => setTab('history')}>
          <History size={17} />
          最近菜单 <span>{Math.min(s.plans.length, 30)}</span>
        </button>
      </div>
      {tab === 'favorites' ? (
        s.favorites.length ? (
          <div className="saved-grid">
            {s.favorites.map((f) => (
              <article className="panel saved-card" key={f.id}>
                <div className="saved-card-icon">🍱</div>
                <p className="eyebrow">{f.servings} 人份 · 收藏的搭配</p>
                <h3>{f.recipeIds.map((id) => recipeMap[id]?.name || '已移除菜谱').join(' + ')}</h3>
                <p className="field-note">再次使用会按当前条件核对热量、时间与库存。</p>
                <button className="primary" onClick={() => reuse(f.recipeIds, f.servings)}>
                  重新使用 <ArrowRight size={16} />
                </button>
                <button
                  className="text-button"
                  onClick={() => s.action(() => removeFavorite(f.id), '已取消收藏')}
                >
                  取消收藏
                </button>
              </article>
            ))}
          </div>
        ) : (
          <div className="empty-state">
            <Heart size={42} strokeWidth={1.3} />
            <h2>喜欢的搭配，值得再吃一次</h2>
            <p>在推荐菜单上点击爱心，就能在这里找到它。</p>
            <Link className="primary" to="/">
              去搭配今天的菜单
            </Link>
          </div>
        )
      ) : s.plans.length ? (
        <div className="history-list">
          {s.plans.slice(0, 30).map((p) => (
            <article className="panel history-card" key={p.id}>
              <span className={`history-status status-${p.status}`}>
                {p.status === 'planned' ? '待开饭' : p.status === 'completed' ? '已完成' : '已撤销'}
              </span>
              <div>
                <Link to={`/plans/${p.id}`}>
                  <h3>{p.snapshot.recipes.map((r) => r.name).join(' + ')}</h3>
                </Link>
                <p>
                  {new Date(p.createdAt).toLocaleString('zh-CN')} · {p.snapshot.servings} 人份 · 约{' '}
                  {Math.round(p.snapshot.kcal / p.snapshot.servings)} 千卡 / 人
                </p>
              </div>
              <Link className="secondary" to={`/plans/${p.id}`}>
                查看 <ChevronRight size={15} />
              </Link>
              <button
                className="text-button"
                onClick={() =>
                  reuse(
                    p.snapshot.recipes.map((r) => r.id),
                    p.snapshot.servings,
                  )
                }
              >
                再做一餐
              </button>
            </article>
          ))}
        </div>
      ) : (
        <div className="empty-state">
          <History size={42} />
          <h2>第一餐，正等着开场</h2>
          <p>保存计划和完成做饭后，记录会出现在这里。</p>
        </div>
      )}
      {detail && (
        <Modal title="按当前条件重新核对的菜单" onClose={() => setDetail(undefined)} wide>
          <MenuDetail menu={detail} />
        </Modal>
      )}
    </>
  );
}
function PlanPage(s: State) {
  const { id } = useParams(),
    plan = s.plans.find((p) => p.id === id);
  const [completing, setCompleting] = useState(false),
    [undo, setUndo] = useState(false);
  if (!plan)
    return (
      <div className="empty-state">
        <BookOpen size={40} />
        <h1>这份计划不在这里了</h1>
        <Link className="primary" to="/">
          重新搭配一餐
        </Link>
      </div>
    );
  return (
    <>
      <div className="breadcrumb">
        <Link to="/favorites">收藏与最近菜单</Link>
        <ChevronRight size={14} />
        <span>做饭计划</span>
      </div>
      <PageTitle
        eyebrow="TAKE YOUR TIME, ENJOY YOUR MEAL"
        title={plan.snapshot.recipes.map((r) => r.name).join(' + ')}
        description={
          plan.status === 'planned'
            ? '计划已保存。开饭前后核对用量，确认完成才扣减库存。'
            : plan.status === 'completed'
              ? '这一餐已完成，下面保留当时的菜谱与用量快照。'
              : '本次完成已撤销，消耗量已按操作记录恢复。'
        }
      >
        <span className={`history-status status-${plan.status}`}>
          {plan.status === 'planned' ? '待开饭' : plan.status === 'completed' ? '已完成' : '已撤销'}
        </span>
      </PageTitle>
      <section className="panel plan-panel">
        <MenuDetail menu={plan.snapshot} historical />
        {plan.actualUsage && (
          <section className="actual-consumption">
            <h3>本次实际消耗记录</h3>
            <p className="field-note">
              实际整餐估算热量：
              {plan.actualKcal == null ? '数据不完整' : `${Math.round(plan.actualKcal)} 千卡`}
              。以下按完成时核对的用量保存。
            </p>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>食材</th>
                    <th>实际用量</th>
                    <th>本次补买</th>
                  </tr>
                </thead>
                <tbody>
                  {plan.actualUsage.map((u) => (
                    <tr key={u.ingredientId}>
                      <th>
                        {plan.snapshot.ingredientSnapshot[u.ingredientId]?.name || u.ingredientId}
                      </th>
                      <td>{grams(u.actual)}</td>
                      <td>{grams(u.purchased)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
        {plan.status === 'planned' && (
          <button className="primary full" onClick={() => setCompleting(true)}>
            <Check size={19} />
            做完了，确认实际用量
          </button>
        )}
        {plan.status === 'completed' && (
          <button className="secondary" onClick={() => setUndo(true)}>
            <Undo2 size={17} />
            撤销本次扣减
          </button>
        )}
        {plan.status === 'cancelled' && (
          <Link className="primary" to="/">
            重新推荐下一餐
          </Link>
        )}
      </section>
      {completing && (
        <Completion
          plan={plan}
          lots={s.lots}
          pantry={s.conditions.pantry}
          epoch={s.epoch}
          onClose={() => setCompleting(false)}
          onDone={() => s.notify('这一餐已完成，库存已按实际用量更新')}
        />
      )}{' '}
      {undo && (
        <Modal title="撤销这次库存扣减？" onClose={() => setUndo(false)}>
          <p>
            按本次消耗量恢复库存，保留之后发生的数量变动。已删除的批次将按本次消耗量重建；未知数量发生冲突时会停止并提示核对。
          </p>
          <div className="modal-actions">
            <button className="secondary" onClick={() => setUndo(false)}>
              返回
            </button>
            <button
              className="primary"
              onClick={async () => {
                if (
                  await s.action(
                    () => undoCompletion(`complete:${plan.id}`),
                    '已撤销本次扣减；如有删除批次，已按消耗量重建',
                  )
                )
                  setUndo(false);
              }}
            >
              确认撤销
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
function SettingsPage(s: State) {
  const [preview, setPreview] = useState<Backup>(),
    [clear, setClear] = useState(0),
    [confirm, setConfirm] = useState('');
  async function download() {
    await s.action(async () => {
      const data = await exportBackup(),
        blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
        url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `拾味-备份-${localDate()}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }, '备份文件已生成');
  }
  return (
    <>
      <PageTitle
        eyebrow="MAKE THIS KITCHEN YOURS"
        title="设置与数据"
        description="把习惯留在这里，把数据握在自己手里。"
      />
      <AccountPanel />
      <div className="settings-grid">
        <section className="panel settings-panel">
          <h2>
            <Settings2 size={21} />
            我的默认偏好
          </h2>
          {s.mode === 'fine' ? (
            <>
              <p className="field-note">保存后作为下次打开的默认条件。首页也可临时调整。</p>
              <ConditionsForm value={s.conditions} onChange={s.setConditions} compact />
              <button
                className="primary full"
                onClick={() => s.action(() => saveSettings(s.conditions), '偏好已保存到账号')}
              >
                保存默认偏好
              </button>
            </>
          ) : (
            <>
              <p>粗略菜谱只需要食材名称，不用填写人数、分量、热量或时间限制。</p>
              <p className="field-note">
                如果想精确安排一餐，可以切换精细菜谱。两种模式各自保存清单，切换不会覆盖已有库存。
              </p>
              <button className="secondary full" onClick={() => s.action(() => saveMode('fine'))}>
                切换到精细菜谱
              </button>
            </>
          )}
        </section>
        <div className="stack">
          <section className="panel settings-panel">
            <h2>
              <ShieldCheck size={21} />
              账号数据与备份
            </h2>
            <p>
              食材、收藏、偏好和做饭记录保存在账号服务中。登录同一账号可跨设备读取，不再依赖本机数据库。
            </p>
            <p className="field-note">
              JSON 导出是额外备份；导入前会校验和预览，确认后替换当前账号数据。
            </p>
            <button className="secondary full" onClick={download}>
              <ArrowDownToLine size={17} />
              导出全部数据（JSON）
            </button>
            <label className="secondary full file-button">
              <Upload size={17} />
              导入备份文件
              <input
                aria-label="导入备份文件"
                type="file"
                accept=".json,application/json"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (file) await s.action(async () => setPreview(await parseBackup(file)));
                  e.target.value = '';
                }}
              />
            </label>
            <p className="field-note">
              仅支持全量替换。先校验，再预览并确认；无效文件不会改变原数据。上限 10 MB / 20000 条。
            </p>
          </section>
          <section className="panel settings-panel">
            <h2>
              <BookOpen size={21} />
              关于这份菜单
            </h2>
            <p>拾味 0.4.0 · {catalogVersion}</p>
            <p>
              {sourceRecipes.length} 道有出处菜谱 · {selectableIngredients.length} 项食材 ·{' '}
              {recipes.length} 道精细开发配方
            </p>
            <p className="notice">
              粗略菜谱保留 HowToCook
              原文出处，不计算热量。精细配方与营养估值仍待人工审核，正式营养发布校验会阻止未经审核的数据上线。
            </p>
            <p className="field-note">
              热量按可食部与投入食用油估算。不是医学营养方案。计划使用日期不代表食品安全判断。
            </p>
            <p className="field-note">
              账号数据需要联网读取和保存。界面只保留本次查看所需的内存数据，不使用浏览器数据库持久保存。
            </p>
          </section>
          <section className="panel settings-panel danger-zone">
            <h2>
              <Trash2 size={20} />
              清空个人数据
            </h2>
            <p>清除库存、偏好、收藏、历史和操作凭证；不会清理应用资源缓存。</p>
            <button className="danger-outline" onClick={() => setClear(1)}>
              清空个人数据
            </button>
          </section>
        </div>
      </div>
      {preview && (
        <Modal title="导入预览 · 将替换当前账号数据" onClose={() => setPreview(undefined)}>
          <p className="notice">请先导出当前数据。确认后会全量替换，无法合并，也无法撤销。</p>
          <dl className="backup-preview">
            <dt>粗略食材清单</dt>
            <dd>{preview.roughIngredients.length}</dd>
            <dt>粗略做饭记录</dt>
            <dd>{preview.roughMeals.length}</dd>
            <dt>精细库存批次</dt>
            <dd>{preview.inventoryLots.length}</dd>
            <dt>收藏菜单</dt>
            <dd>{preview.favorites.length}</dd>
            <dt>做饭记录</dt>
            <dd>{preview.mealPlans.length}</dd>
            <dt>操作凭证</dt>
            <dd>{preview.inventoryOperations.length}</dd>
            <dt>备份时间</dt>
            <dd>{new Date(preview.exportedAt).toLocaleString('zh-CN')}</dd>
          </dl>
          <div className="modal-actions">
            <button className="secondary" onClick={download}>
              先导出当前数据
            </button>
            <button
              className="primary"
              onClick={async () => {
                if (await s.action(() => replaceBackup(preview), '备份已恢复')) {
                  s.setConditions(preview.settings);
                  setPreview(undefined);
                }
              }}
            >
              确认替换并导入
            </button>
          </div>
        </Modal>
      )}
      {clear > 0 && (
        <Modal
          title={clear === 1 ? '先备份，再清空' : '再次确认清空个人数据'}
          onClose={() => {
            setClear(0);
            setConfirm('');
          }}
        >
          {clear === 1 ? (
            <>
              <p>
                此操作会清空当前账号的食材、偏好、收藏和记录，其他设备也会同步更新。建议先导出备份。
              </p>
              <div className="modal-actions">
                <button className="secondary" onClick={download}>
                  先导出备份
                </button>
                <button className="danger" onClick={() => setClear(2)}>
                  继续清空
                </button>
              </div>
            </>
          ) : (
            <div className="stack">
              <label>
                输入「清空」确认
                <input
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  placeholder="清空"
                />
              </label>
              <button
                className="danger"
                disabled={confirm !== '清空'}
                onClick={async () => {
                  if (await s.action(() => clearData(), '个人数据已清空')) {
                    s.setConditions(defaults);
                    setClear(0);
                    setConfirm('');
                  }
                }}
              >
                永久清空个人数据
              </button>
            </div>
          )}
        </Modal>
      )}
    </>
  );
}
