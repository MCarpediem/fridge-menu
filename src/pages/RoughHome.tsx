import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, BookOpen, Check, Heart, Plus, Search, Sprout, Undo2, X } from 'lucide-react';
import { searchIngredients, findIngredientsByName } from '../data/catalog';
import { ingredientKey, retrieveRecipes, sourceRecipes } from '../domain/retrieval';
import type { RoughIngredient, RoughMenu } from '../domain/source-types';
import type { Favorite, Lot, Conditions } from '../domain/types';
import { db } from '../db/database';
import {
  favoriteRoughMenu,
  planRoughMenu,
  toggleRoughIngredient,
  addInventoryNamesToRough,
  resetRoughIngredients,
  restoreRoughIngredients,
} from '../services/rough';
import { Modal } from '../components/Modal';
import { SourceRecipeDetail } from '../components/SourceRecipeDetail';
import { recommendRoughMenus, type RoughRecommendation } from '../domain/rough-menus';
import { RoughMenuCard, RoughMenuDetail } from '../components/RoughMenuCard';
import { useAccount } from '../components/AccountGate';
import { settleAccountWrites } from '../services/account-api';
import { MealSizeControl } from '../components/MealSizeControl';
import { requiredDishCount } from '../domain/meal-size';
import { IngredientPicker } from '../components/IngredientPicker';
import { useLiveQuery } from 'dexie-react-hooks';
import { readIngredientUsage } from '../services/ingredient-usage';
type Action = (work: () => Promise<unknown>, success?: string) => Promise<boolean>;
export function RoughHome({
  selected,
  lots,
  favorites,
  action,
  storageError,
  inventory = false,
  conditions,
  onConditionsChange,
}: {
  selected: RoughIngredient[];
  lots: Lot[];
  favorites: Favorite[];
  action: Action;
  storageError?: string;
  inventory?: boolean;
  conditions?: Conditions;
  onConditionsChange?: (value: Conditions) => void;
}) {
  const account = useAccount();
  const [query, setQuery] = useState(''),
    [custom, setCustom] = useState(''),
    [generated, setGenerated] = useState(false),
    [selectionKey, setSelectionKey] = useState(''),
    [detail, setDetail] = useState<RoughMenu>(),
    [recommendation, setRecommendation] = useState<RoughRecommendation>(),
    [run, setRun] = useState(0),
    [feedback, setFeedback] = useState(''),
    [seen, setSeen] = useState<string[]>([]);
  const [resetBusy, setResetBusy] = useState(false),
    [removed, setRemoved] = useState<RoughIngredient[]>();
  const resultsHeading = useRef<HTMLHeadingElement>(null),
    picker = useRef<HTMLElement>(null),
    findButton = useRef<HTMLButtonElement>(null);
  const navigate = useNavigate(),
    location = useLocation(),
    handledInventoryRequest = useRef(false);
  const currentKey = JSON.stringify([
    selected.map((i) => i.id).sort(),
    conditions?.servings || 1,
    conditions?.dishCount ?? null,
  ]);
  const stale = generated && selectionKey !== currentKey;
  useEffect(() => {
    if (
      !inventory &&
      location.state?.recommendRoughFromInventory &&
      selected.length &&
      !handledInventoryRequest.current
    ) {
      handledInventoryRequest.current = true;
      findRecipes();
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [location.state, currentKey, inventory]);
  useEffect(() => {
    if (!run) return;
    const frame = requestAnimationFrame(() => {
      const heading = resultsHeading.current;
      heading?.focus({ preventScroll: true });
      heading?.scrollIntoView({
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
        block: 'start',
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [run]);
  async function findRecipes(next = false) {
    await settleAccountWrites();
    const latest = await db.roughIngredients.toArray();
    if (!latest.length) {
      setFeedback('先点选几样食材，再帮你搭配一顿饭。');
      picker.current?.querySelector<HTMLInputElement>('input')?.focus();
      return;
    }
    const skip = next && !stale ? seen : [];
    const result = recommendRoughMenus(latest, {
      skip,
      servings: conditions?.servings,
      dishCount: conditions?.dishCount,
    });
    setRecommendation(result);
    setSeen([...skip, ...result.menus.map((m) => m.id)]);
    setGenerated(true);
    setSelectionKey(
      JSON.stringify([
        latest.map((i) => i.id).sort(),
        conditions?.servings || 1,
        conditions?.dishCount ?? null,
      ]),
    );
    setRun((n) => n + 1);
    setFeedback(
      result.menus.length
        ? `已搭配 ${result.menus.length} 套一餐方案，最多用到 ${result.maxUsed} / ${latest.length} 种已选食材。`
        : result.total
          ? '这些搭配已看完，可以重新搭配或调整食材。'
          : '现有菜谱暂时无法把这些食材搭成一餐，请再选几样食材或去菜谱库查看单菜。',
    );
  }
  const usage = useLiveQuery(() => readIngredientUsage(), []) || {};
  const standardChoices = searchIngredients(query).map((i) => ({
    name: i.name,
    ingredientId: i.id,
  }));
  const choices = standardChoices.slice(0, 30);
  function toggle(name: string, ingredientId: string | null) {
    action(async () => {
      await toggleRoughIngredient({ name, ingredientId });
      setRemoved(undefined);
    });
  }
  async function resetSelection() {
    if (resetBusy) return;
    setResetBusy(true);
    try {
      await action(async () => {
        const previous = await resetRoughIngredients(selected);
        setRemoved(previous);
        setQuery('');
        setCustom('');
        setGenerated(false);
        setRecommendation(undefined);
        setDetail(undefined);
        setSeen([]);
        setFeedback('');
      });
    } finally {
      setResetBusy(false);
    }
  }
  async function bringInventory() {
    await action(() => addInventoryNamesToRough(), '已带入食材名称，精细库存和数量保持原样');
  }
  return (
    <>
      <section className="rough-hero">
        <p className="eyebrow">
          <Sprout size={14} /> SHIWEI · SIMPLE INGREDIENTS, REAL RECIPES
        </p>
        <h1>
          手边的食材，
          <br className="mobile-break" />
          也能拾得好味。
        </h1>
        <p>
          不用称重，不用算热量。列出家里有什么，
          <br className="mobile-break" />
          搭配有出处的家常菜，凑成好好的一餐。
        </p>
      </section>
      <div className="rough-layout">
        <section className="panel rough-picker" ref={picker}>
          <div className="section-title">
            <div>
              <p className="eyebrow">01 / 食材清单</p>
              <h2>{inventory ? '我的食材清单' : '今天手边有什么？'}</h2>
            </div>
            <div className="rough-selection-actions">
              <span className="selection-count">已选 {selected.length} 种</span>
              <button
                type="button"
                className="text-button"
                disabled={!selected.length || resetBusy || account.syncing || !!storageError}
                onClick={() => void resetSelection()}
              >
                <Undo2 size={14} />
                重置食材
              </button>
            </div>
          </div>
          {removed?.length && !selected.length ? (
            <div className="fridge-undo" role="status">
              <span>已重置食材清单</span>
              <button
                type="button"
                className="text-button"
                disabled={resetBusy || account.syncing || !!storageError}
                onClick={async () => {
                  setResetBusy(true);
                  try {
                    if (await action(() => restoreRoughIngredients(removed))) setRemoved(undefined);
                  } finally {
                    setResetBusy(false);
                  }
                }}
              >
                撤销
              </button>
            </div>
          ) : null}
          <label className="search-box">
            <Search size={18} />
            <input
              aria-label="搜索粗略食材"
              placeholder="找食材，如番茄、鸡蛋、马铃薯"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          {query ? (
            <div className="rough-ingredient-options">
              {choices.map((i) => {
                const key = ingredientKey(i),
                  checked = selected.some((s) => ingredientKey(s) === key);
                return (
                  <button
                    key={key}
                    className={checked ? 'is-selected' : ''}
                    aria-pressed={checked}
                    onClick={() => toggle(i.name, i.ingredientId)}
                    disabled={!!storageError}
                  >
                    {checked ? <Check size={15} /> : <Plus size={15} />} {i.name}
                  </button>
                );
              })}
            </div>
          ) : (
            <IngredientPicker
              selected={selected}
              usage={usage}
              disabled={!!storageError || account.syncing}
              onToggle={toggle}
            />
          )}
          {query && !choices.length && (
            <p className="field-note">没有标准匹配，也可以在下面直接记下食材名字。</p>
          )}
          <form
            className="rough-custom"
            onSubmit={(e) => {
              e.preventDefault();
              const name = custom.trim();
              if (!name) return;
              const matches = findIngredientsByName(name);
              if (matches.length > 1) {
                setQuery(name);
                setCustom('');
                setFeedback(`请点选具体种类：${matches.map((i) => i.name).join('、')}`);
                return;
              }
              const standard = matches[0];
              toggle(standard?.name || name, standard?.id || null);
              setCustom('');
            }}
          >
            <label>
              <span>其他食材</span>
              <input
                aria-label="其他粗略食材"
                maxLength={80}
                placeholder="没有找到？输入名称即可"
                value={custom}
                onChange={(e) => setCustom(e.target.value)}
              />
            </label>
            <button className="secondary" type="submit" disabled={!custom.trim() || !!storageError}>
              加入
            </button>
          </form>
          {lots.length > 0 && (
            <button className="text-button" onClick={bringInventory}>
              从精细库存带入食材名称 <ArrowRight size={14} />
            </button>
          )}
          <div className="rough-selected">
            <h3>我的清单</h3>
            {selected.length ? (
              <div className="chips">
                {selected.map((i) => (
                  <button
                    key={i.id}
                    onClick={() => toggle(i.name, i.ingredientId)}
                    aria-label={`移除${i.name}`}
                  >
                    {i.name}
                    <X size={13} />
                  </button>
                ))}
              </div>
            ) : (
              <p>点选几样食材就好，分量留到精细模式再说。</p>
            )}
          </div>
          {!inventory && (
            <div className="rough-party-options">
              {conditions && onConditionsChange && (
                <MealSizeControl
                  value={conditions}
                  onChange={(patch) => onConditionsChange({ ...conditions, ...patch })}
                />
              )}
            </div>
          )}
          {!inventory && (
            <button
              className="primary full"
              ref={findButton}
              disabled={!!storageError || account.syncing}
              onClick={() => findRecipes()}
              aria-describedby="recipe-search-feedback"
            >
              用这些食材搭配一餐 <ArrowRight size={17} />
            </button>
          )}
          {!inventory && (
            <p
              id="recipe-search-feedback"
              className="recipe-search-feedback"
              role="status"
              aria-live="polite"
            >
              {feedback}
            </p>
          )}
          {inventory && (
            <Link to="/" className="primary full">
              用清单去搭配一餐 <ArrowRight size={16} />
            </Link>
          )}
          <p className="field-note">
            这里只保存食材名称。粗略清单与精细库存分开维护，不会更改已录入的数量。
          </p>
        </section>
        <aside className="rough-aside">
          <section className="kitchen-note">
            <p className="eyebrow">少一点设置，多一点烟火气</p>
            <h3>
              有菜谱可循，
              <br />
              做饭更踏实。
            </h3>
            <p>
              用几样食材，按用餐人数搭配家常菜。
              <br />
              油盐酱醋单独列出，做前再核对。
              <br />
              想管理分量与热量，切换精细菜谱。
            </p>
          </section>
          <section className="panel source-summary">
            <BookOpen size={24} />
            <h3>{sourceRecipes.length} 道有出处的家常菜</h3>
            <p>来自 HowToCook 开源菜谱库，保留具体配料、原始步骤、来源链接和固定版本。</p>
            <Link to="/recipes">
              去菜谱库随便逛逛 <ArrowRight size={15} />
            </Link>
          </section>
        </aside>
      </div>
      {!inventory && (
        <section className="rough-results">
          <div className="section-title">
            <div>
              <p className="eyebrow">02 / 搭配一顿饭</p>
              <h2 ref={resultsHeading} tabIndex={-1} className="rough-results-heading">
                {generated ? '把几样食材，搭成一顿饭' : '好味道，先从食材开始'}
              </h2>
            </div>
            <Link className="text-button" to="/recipes">
              浏览全部菜谱 <ArrowRight size={15} />
            </Link>
          </div>
          {stale && (
            <p className="notice" role="status">
              食材清单已修改，请重新搭配一餐。
            </p>
          )}
          {!generated ? (
            <div className="result-placeholder">
              <div className="placeholder-icons">🥬 + 🍳 = 🍱</div>
              <h3>选好几样食材，搭成一顿有滋味的饭</h3>
              <p>优先用到更多已选食材，按人数安排菜数；少人数也可选择米面等单菜成餐。</p>
            </div>
          ) : (
            <>
              <div className="rough-result-summary">
                <p role="status">
                  每套都是一餐搭配 ·{' '}
                  {conditions && requiredDishCount(conditions) !== null
                    ? `${conditions.servings} 人 / ${requiredDishCount(conditions)} 道菜，主食另列`
                    : '优先覆盖更多已选食材'}
                </p>
                <button
                  className="text-button"
                  onClick={() => {
                    findButton.current?.focus({ preventScroll: true });
                    picker.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }}
                >
                  修改食材清单 ↑
                </button>
              </div>
              <p className="field-note">
                每道菜保留原文做法，不会把一种食材的多种做法当成一顿饭。缺料、未用食材和主食情况分别列出。
              </p>
              {recommendation?.menus.length ? (
                <>
                  <div className="rough-meal-grid">
                    {recommendation.menus.map((menu, index) => (
                      <RoughMenuCard
                        key={menu.id}
                        menu={menu}
                        index={index}
                        saved={favorites.some((f) => f.sourceMenu?.id === menu.id)}
                        stale={stale}
                        onDetail={() => setDetail(menu)}
                        onFavorite={() => action(() => favoriteRoughMenu(menu), '整餐收藏已更新')}
                        onPlan={() =>
                          action(async () => {
                            const id = await planRoughMenu(menu);
                            navigate(`/rough-plans/${id}`);
                          }, '已保存整餐计划，粗略模式不会扣减库存')
                        }
                      />
                    ))}
                  </div>
                  <button
                    className="secondary load-more"
                    disabled={stale}
                    onClick={() => findRecipes(true)}
                  >
                    换一组整餐搭配
                  </button>
                </>
              ) : (
                <div className="notice">
                  {recommendation?.total
                    ? '这些整餐搭配已经看完，可以重新搭配或调整食材。'
                    : conditions && requiredDishCount(conditions) !== null
                      ? `当前还未找到 ${conditions.servings} 人、${requiredDishCount(conditions)} 道菜的整餐搭配。可以补选食材或主动调整菜数，不会自动缩成两道菜。`
                      : '暂时没有合适的整餐搭配。只有一种食材的多种做法不会被凑成一餐，请再选几样食材。'}
                  <Link className="text-button" to="/recipes">
                    去菜谱库查看单道菜 →
                  </Link>
                </div>
              )}
            </>
          )}
        </section>
      )}
      {detail && (
        <Modal
          title={detail.recipes.map((r) => r.name).join(' + ')}
          onClose={() => setDetail(undefined)}
          wide
        >
          <RoughMenuDetail menu={detail} />
          {detail.recipes.map((recipe, index) => (
            <section className="rough-menu-recipe" key={recipe.id}>
              <h3>
                第 {index + 1} 道 · {recipe.name}
              </h3>
              <SourceRecipeDetail recipe={recipe} />
            </section>
          ))}
        </Modal>
      )}
    </>
  );
}
export function SourceCard({
  hit,
  favorites,
  onDetail,
  onFavorite,
  onPlan,
  disabled = false,
}: {
  hit: ReturnType<typeof retrieveRecipes>[number];
  favorites: Favorite[];
  onDetail: () => void;
  onFavorite: () => void;
  onPlan?: () => void;
  disabled?: boolean;
}) {
  const { recipe, missing } = hit,
    saved = favorites.some((f) => f.sourceRecipe?.id === recipe.id);
  return (
    <article className={`panel source-card ${disabled ? 'stale' : ''}`}>
      <div className="source-card-top">
        <span className="eyebrow">
          {recipe.category} · {recipe.source.name}
        </span>
        <button
          className={`icon-button ${saved ? 'saved' : ''}`}
          aria-label={saved ? '取消收藏菜谱' : '收藏菜谱'}
          disabled={disabled}
          onClick={onFavorite}
        >
          <Heart size={18} fill={saved ? 'currentColor' : 'none'} />
        </button>
      </div>
      <h3>{recipe.name}</h3>
      <p className="source-card-ingredients">
        {recipe.ingredients
          .filter((i) => !i.optional && i.kind === 'food')
          .map((i) => i.name)
          .join(' · ')}
      </p>
      <span className={`stock-status ${missing.length ? 'warning' : 'good'}`}>
        {missing.length
          ? `还缺：${missing.map((i) => i.name).join('、')}`
          : '主食材已选齐 · 用量自行核对'}
      </span>
      <p className="field-note">
        另核对调料：{hit.seasonings.map((i) => i.name).join('、') || '按原文确认'}
      </p>
      <div className="source-card-actions">
        <button className="secondary" onClick={onDetail}>
          查看具体做法 <ArrowRight size={14} />
        </button>
        {onPlan && (
          <button className="primary" disabled={disabled} onClick={onPlan}>
            就做这道
          </button>
        )}
      </div>
    </article>
  );
}
