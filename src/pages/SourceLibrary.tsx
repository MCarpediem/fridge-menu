import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { BookOpen, Check, ExternalLink, Heart, Search } from 'lucide-react';
import type { Favorite, Plan } from '../domain/types';
import { recipeMap } from '../data/catalog';
import { removeFavorite } from '../services/storage';
import { FavoriteButton } from '../components/FavoriteButton';
import type { RoughIngredient, RoughMeal, RoughMenu, SourceRecipe } from '../domain/source-types';
import { retrieveRecipes, sourceRecipeMap, sourceRecipes } from '../domain/retrieval';
import { SourceRecipeDetail } from '../components/SourceRecipeDetail';
import { SourceCard } from './RoughHome';
import {
  favoriteSourceRecipe,
  planRoughMenu,
  planRoughMeal,
  completeRoughMeal,
} from '../services/rough';
import { RoughMenuDetail } from '../components/RoughMenuCard';
import { Modal } from '../components/Modal';
type Action = (work: () => Promise<unknown>, success?: string) => Promise<boolean>;
interface Props {
  selected: RoughIngredient[];
  favorites: Favorite[];
  action: Action;
}
export function SourceLibrary({ selected, favorites, action }: Props) {
  const [query, setQuery] = useState(''),
    [category, setCategory] = useState('全部'),
    [only, setOnly] = useState(false),
    [limit, setLimit] = useState(12);
  const navigate = useNavigate();
  const hits = retrieveRecipes({ ingredients: selected, query, category, onlyAvailable: only });
  return (
    <>
      <div className="page-title">
        <div>
          <p className="eyebrow">REAL RECIPES, WITH A SOURCE</p>
          <h1>有谱可循</h1>
          <p>不是临时拼出的做法，而是一道道有原文出处的家常菜。</p>
        </div>
        <BookOpen size={32} />
      </div>
      <section className="panel library-toolbar">
        <label className="search-box">
          <Search size={18} />
          <input
            aria-label="搜索有出处的菜谱"
            placeholder="搜菜名或食材，如番茄 鸡蛋"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setLimit(12);
            }}
          />
        </label>
        <div className="chips">
          {['全部', '素菜', '荤菜', '水产', '主食', '汤羹', '早餐'].map((c) => (
            <button
              key={c}
              aria-pressed={category === c}
              onClick={() => {
                setCategory(c);
                setLimit(12);
              }}
            >
              {c}
            </button>
          ))}
        </div>
        <label className="check-line">
          <input type="checkbox" checked={only} onChange={(e) => setOnly(e.target.checked)} />
          只看粗略清单中主食材已选齐的菜谱
        </label>
      </section>
      <div className="library-count">
        <span>
          找到 {hits.length} 道 · 已收录 {sourceRecipes.length} 道 HowToCook 菜谱
        </span>
        <a href="https://github.com/Anduin2017/HowToCook" target="_blank" rel="noopener noreferrer">
          开源出处 <ExternalLink size={13} />
        </a>
      </div>
      <div className="source-card-grid">
        {hits.slice(0, limit).map((hit) => (
          <SourceCard
            key={hit.recipe.id}
            hit={hit}
            favorites={favorites}
            onDetail={() => navigate(`/recipes/${encodeURIComponent(hit.recipe.id)}`)}
            onFavorite={() => action(() => favoriteSourceRecipe(hit.recipe), '收藏已更新')}
          />
        ))}
      </div>
      {hits.length > limit && (
        <button className="secondary load-more" onClick={() => setLimit(limit + 12)}>
          再看 12 道菜
        </button>
      )}
      {!hits.length && (
        <div className="empty-state">
          <Search size={36} />
          <h2>暂时没有找到这道菜</h2>
          <p>试试更短的菜名、食材，或取消「主食材已选齐」筛选。</p>
        </div>
      )}
    </>
  );
}
export function SourceRecipePage({ favorites, action }: Pick<Props, 'favorites' | 'action'>) {
  const { id } = useParams();
  const recipe =
    sourceRecipeMap[id || ''] || favorites.find((f) => f.sourceRecipe?.id === id)?.sourceRecipe;
  const navigate = useNavigate();
  if (!recipe)
    return (
      <div className="empty-state">
        <h1>没有找到这份菜谱</h1>
        <Link to="/recipes" className="primary">
          返回菜谱库
        </Link>
      </div>
    );
  const saved = favorites.some((f) => f.sourceRecipe?.id === recipe.id);
  return (
    <>
      <div className="breadcrumb">
        <Link to="/recipes">有谱可循</Link>
        <span> / {recipe.name}</span>
      </div>
      <div className="page-title">
        <div>
          <p className="eyebrow">{recipe.category} · 有出处的菜谱</p>
          <h1>{recipe.name}</h1>
          <p>先看看配料，再照着原文做。粗略菜谱无需填写分量。</p>
        </div>
      </div>
      <section className="panel plan-panel">
        <SourceRecipeDetail recipe={recipe} />
        <div className="source-detail-actions">
          <FavoriteButton
            className="secondary"
            size={17}
            showText
            saved={saved}
            label={saved ? '取消收藏菜谱' : '收藏菜谱'}
            onToggle={() => action(() => favoriteSourceRecipe(recipe), '收藏已更新')}
          />
          <button
            className="primary"
            onClick={() =>
              action(async () => {
                const next = await planRoughMeal(recipe);
                navigate(`/rough-plans/${next}`);
              }, '已保存粗略做饭计划')
            }
          >
            就做这道
          </button>
        </div>
      </section>
    </>
  );
}
export function RoughPlanPage({ plans, action }: { plans: RoughMeal[]; action: Action }) {
  const { id } = useParams(),
    plan = plans.find((p) => p.id === id);
  if (!plan)
    return (
      <div className="empty-state">
        <h1>没有找到这份做饭计划</h1>
        <Link to="/" className="primary">
          回到拾味
        </Link>
      </div>
    );
  return (
    <>
      <div className="page-title">
        <div>
          <p className="eyebrow">
            粗略菜谱 · {plan.status === 'completed' ? '已做过的一餐' : '今天就做这道'}
          </p>
          <h1>{plan.menu ? plan.menu.recipes.map((r) => r.name).join(' + ') : plan.recipe.name}</h1>
          <p>
            {plan.status === 'completed'
              ? '这一餐已记录。粗略模式没有扣减任何精细库存。'
              : '这份计划已保存，切换页面也不会丢失。粗略模式不记录分量，不扣库存。'}
          </p>
        </div>
        <span className={`history-status status-${plan.status}`}>
          {plan.status === 'completed' ? '已完成' : '待开饭'}
        </span>
      </div>
      <section className="panel plan-panel">
        {plan.menu ? (
          <>
            <RoughMenuDetail menu={plan.menu} />
            {plan.menu.recipes.map((recipe, index) => (
              <section className="rough-menu-recipe" key={recipe.id}>
                <h3>
                  第 {index + 1} 道 · {recipe.name}
                </h3>
                <SourceRecipeDetail recipe={recipe} />
              </section>
            ))}
          </>
        ) : (
          <SourceRecipeDetail recipe={plan.recipe} />
        )}
        {plan.status === 'planned' ? (
          <button
            className="primary full"
            onClick={() =>
              action(() => completeRoughMeal(plan.id), '已记录这一餐，精细库存保持原样')
            }
          >
            <Check size={18} />
            做完了，记下这一餐
          </button>
        ) : (
          <Link to="/" className="primary">
            再找下一餐
          </Link>
        )}
      </section>
    </>
  );
}
export function SavedLibrary({
  favorites,
  plans,
  action,
  finePlans = [],
  onReuseFine,
}: {
  favorites: Favorite[];
  plans: RoughMeal[];
  action: Action;
  finePlans?: Plan[];
  onReuseFine?: (ids: string[], servings: number) => void;
}) {
  const [tab, setTab] = useState('favorites'),
    [menuDetail, setMenuDetail] = useState<RoughMenu>();
  const navigate = useNavigate();
  const saved = favorites.filter((f) => f.sourceRecipe);
  const menus = favorites.filter((f) => f.sourceMenu);
  const fine = favorites.filter((f) => !f.sourceRecipe && !f.sourceMenu);
  const history = [
    ...plans.map((plan) => ({ kind: 'rough' as const, plan })),
    ...finePlans.map((plan) => ({ kind: 'fine' as const, plan })),
  ]
    .sort((a, b) => b.plan.createdAt.localeCompare(a.plan.createdAt))
    .slice(0, 30);
  return (
    <>
      <div className="page-title">
        <div>
          <p className="eyebrow">GOOD FLAVOURS, WORTH KEEPING</p>
          <h1>留住喜欢的味道</h1>
          <p>喜欢的菜谱和搭配，都在这里。</p>
        </div>
      </div>
      <div className="tabs">
        <button aria-pressed={tab === 'favorites'} onClick={() => setTab('favorites')}>
          收藏菜谱与整餐 <span>{favorites.length}</span>
        </button>
        <button aria-pressed={tab === 'history'} onClick={() => setTab('history')}>
          最近做饭 <span>{history.length}</span>
        </button>
      </div>
      {tab === 'favorites' ? (
        favorites.length ? (
          <div className="saved-grid">
            {menus.map((f) => (
              <article className="panel saved-card" key={f.id}>
                <p className="eyebrow">整餐搭配 · {f.sourceMenu!.recipes.length} 道菜</p>
                <h3>{f.sourceMenu!.recipes.map((r) => r.name).join(' + ')}</h3>
                <p className="field-note">
                  用到 {f.sourceMenu!.used.map((i) => i.name).join('、')}
                  。保存时的食材快照，重新做饭前请核对当前清单。
                </p>
                <button className="secondary full" onClick={() => setMenuDetail(f.sourceMenu)}>
                  查看整餐做法
                </button>
                <button
                  className="primary"
                  onClick={() =>
                    action(async () => {
                      const id = await planRoughMenu(f.sourceMenu!);
                      navigate(`/rough-plans/${id}`);
                    }, '已保存新的整餐计划，请核对当前食材')
                  }
                >
                  再做这套
                </button>
                <button
                  className="text-button"
                  onClick={() => action(() => removeFavorite(f.id), '已取消整餐收藏')}
                >
                  取消整餐收藏
                </button>
              </article>
            ))}
            {saved.map((f) => (
              <article className="panel saved-card" key={f.id}>
                <p className="eyebrow">有原文出处 · {f.sourceRecipe!.source.name}</p>
                <h3>{f.sourceRecipe!.name}</h3>
                <p className="field-note">
                  {f
                    .sourceRecipe!.ingredients.filter((i) => i.kind === 'food' && !i.optional)
                    .map((i) => i.name)
                    .join(' · ')}
                </p>
                <Link to={`/recipes/${encodeURIComponent(f.sourceRecipe!.id)}`} className="primary">
                  查看这道菜 <BookOpen size={16} />
                </Link>
                <button
                  className="text-button"
                  onClick={() => action(() => removeFavorite(f.id), '已取消收藏')}
                >
                  取消收藏
                </button>
              </article>
            ))}
            {fine.map((f) => (
              <article className="panel saved-card" key={f.id}>
                <p className="eyebrow">精细搭配 · {f.servings} 人份</p>
                <h3>{f.recipeIds.map((id) => recipeMap[id]?.name || '已移除菜谱').join(' + ')}</h3>
                <button className="primary" onClick={() => onReuseFine?.(f.recipeIds, f.servings)}>
                  重新使用
                </button>
                <button
                  className="text-button"
                  onClick={() => action(() => removeFavorite(f.id), '已取消收藏')}
                >
                  取消收藏
                </button>
              </article>
            ))}
          </div>
        ) : (
          <div className="empty-state">
            <Heart size={36} />
            <h2>把想再做的那道菜，留在这里</h2>
            <Link to="/recipes" className="primary">
              去菜谱库逛逛
            </Link>
          </div>
        )
      ) : history.length ? (
        <div className="history-list">
          {history.map((entry) => {
            const p = entry.plan;
            const title =
              entry.kind === 'rough'
                ? entry.plan.menu
                  ? entry.plan.menu.recipes.map((r) => r.name).join(' + ')
                  : entry.plan.recipe.name
                : entry.plan.snapshot.recipes.map((r) => r.name).join(' + ');
            return (
              <article className="panel history-card" key={`${entry.kind}:${p.id}`}>
                <span className={`history-status status-${p.status}`}>
                  {p.status === 'completed'
                    ? '已完成'
                    : p.status === 'cancelled'
                      ? '已撤销'
                      : '待开饭'}
                </span>
                <div>
                  <h3>{title}</h3>
                  <p>
                    {new Date(p.createdAt).toLocaleString('zh-CN')} ·{' '}
                    {entry.kind === 'rough' ? '粗略菜谱' : '精细菜谱'}
                  </p>
                </div>
                <Link
                  to={`${entry.kind === 'rough' ? '/rough-plans/' : '/plans/'}${p.id}`}
                  className="secondary"
                >
                  查看记录
                </Link>
                {entry.kind === 'fine' && (
                  <button
                    className="text-button"
                    onClick={() =>
                      onReuseFine?.(
                        entry.plan.snapshot.recipes.map((r) => r.id),
                        entry.plan.snapshot.servings,
                      )
                    }
                  >
                    再做一餐
                  </button>
                )}
              </article>
            );
          })}
        </div>
      ) : (
        <div className="empty-state">
          <BookOpen size={36} />
          <h2>第一餐，从一道家常菜开始</h2>
          <Link to="/" className="primary">
            去找一道菜
          </Link>
        </div>
      )}
      {menuDetail && (
        <Modal
          title={menuDetail.recipes.map((r) => r.name).join(' + ')}
          onClose={() => setMenuDetail(undefined)}
          wide
        >
          <RoughMenuDetail menu={menuDetail} />
          {menuDetail.recipes.map((recipe, index) => (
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
