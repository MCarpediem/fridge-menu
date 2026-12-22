import { ArrowRight, Clock3, Heart, RefreshCw, Utensils } from 'lucide-react';
import type { Menu } from '../domain/types';
import { grams } from '../domain/types';
import { ingredientMap } from '../data/catalog';
import { fineMenuSizeText } from '../domain/meal-size';
import { mealBalanceText } from '../domain/meal-balance';
export function MenuCard({
  menu,
  index,
  onDetail,
  onPlan,
  onFavorite,
  onReplace,
  saved,
  stale,
}: {
  menu: Menu;
  index: number;
  onDetail: () => void;
  onPlan: () => void;
  onFavorite: () => void;
  onReplace: (id: string) => void;
  saved: boolean;
  stale: boolean;
}) {
  const missing = menu.matches.filter((m) => m.status === 'absent' || m.status === 'insufficient'),
    unknown = menu.matches.filter((m) => m.status === 'unknown');
  const staple =
    menu.recipes
      .filter((r) => r.role === 'staple')
      .map((r) => r.name)
      .join('、') ||
    Object.keys(menu.requirements)
      .filter((id) => ingredientMap[id]?.category === '主食')
      .map((id) => ingredientMap[id].name)
      .join('、');
  return (
    <article className={`menu-card ${stale ? 'stale' : ''}`}>
      <div className={`menu-art art-${index % 3}`}>
        <div className="plate">
          <span>
            {menu.recipes[0].role === 'soup'
              ? '🥣'
              : menu.recipes[0].name.includes('面')
                ? '🍜'
                : menu.recipes[0].name.includes('饭')
                  ? '🍚'
                  : '🥗'}
          </span>
          <i />
          <i />
        </div>
        <span className="menu-number">MENU 0{index + 1}</span>
        <button
          className={`save-button ${saved ? 'saved' : ''}`}
          aria-label={saved ? '取消收藏' : '收藏菜单'}
          disabled={stale}
          onClick={onFavorite}
        >
          <Heart size={19} fill={saved ? 'currentColor' : 'none'} />
        </button>
      </div>
      <div className="menu-card-body">
        <p className="eyebrow">
          {menu.servings} 人份 · {fineMenuSizeText(menu.recipes)}
        </p>
        <h3>{menu.recipes.map((r) => r.name).join(' + ')}</h3>
        {mealBalanceText(menu.recipes) && (
          <p className="meal-balance">{mealBalanceText(menu.recipes)}</p>
        )}
        <div className="meal-stats">
          <strong>
            约 {Math.round(menu.kcal / menu.servings)} <small>千卡 / 人</small>
          </strong>
          <span>
            <Clock3 size={15} />约 {menu.minutes} 分钟
          </span>
        </div>
        <p className="field-note">
          整餐约 {Math.round(menu.kcal)} 千卡 · {staple ? `主食：${staple}` : '本套不含主食'}
        </p>
        <div
          className={`stock-status ${missing.length ? 'warning' : unknown.length ? 'pending' : 'good'}`}
        >
          {missing.length
            ? `需补买 ${missing.length} 种食材`
            : unknown.length
              ? '待确认用量'
              : '✓ 食材足够'}
          {unknown.length > 0 && missing.length > 0 ? ' · 另有用量待确认' : ''}
        </div>
        {missing.length > 0 && (
          <p className="missing-line">
            {missing
              .map((m) => `${ingredientMap[m.ingredientId].name} ${grams(m.missing!)}`)
              .join('、')}
          </p>
        )}
        {unknown.length > 0 && (
          <p className="missing-line">
            待核对：{unknown.map((m) => ingredientMap[m.ingredientId].name).join('、')}
          </p>
        )}
        <p className="recommend-reason">{menu.reason}</p>
        <div className="card-links">
          <button onClick={onDetail}>
            查看做法 <ArrowRight size={15} />
          </button>
          {menu.recipes.length === 1 ? (
            <button disabled={stale} onClick={() => onReplace(menu.recipes[0].id)}>
              <RefreshCw size={14} />
              换一道
            </button>
          ) : (
            <label className="replace-select">
              <RefreshCw size={14} />
              <select
                aria-label="选择换掉的菜"
                disabled={stale}
                value=""
                onChange={(e) => {
                  if (e.target.value) onReplace(e.target.value);
                }}
              >
                <option value="">换一道菜</option>
                {menu.recipes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        <button className="primary full" disabled={stale} onClick={onPlan}>
          <Utensils size={16} />
          就吃这套
        </button>
      </div>
    </article>
  );
}
