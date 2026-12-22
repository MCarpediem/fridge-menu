import { ArrowRight, Heart, Utensils } from 'lucide-react';
import { ingredientMap } from '../data/catalog';
import { ingredientKey } from '../domain/retrieval';
import { menuFoodIngredients } from '../domain/rough-menus';
import type { RoughMenu, SourceIngredient } from '../domain/source-types';
export const sourceIngredientName = (i: Pick<SourceIngredient, 'ingredientId' | 'name'>) =>
  i.ingredientId ? ingredientMap[i.ingredientId]?.name || i.name : i.name;
export function RoughMenuCard({
  menu,
  index,
  saved,
  stale,
  onDetail,
  onPlan,
  onFavorite,
}: {
  menu: RoughMenu;
  index: number;
  saved: boolean;
  stale: boolean;
  onDetail: () => void;
  onPlan: () => void;
  onFavorite: () => void;
}) {
  return (
    <article className={`panel rough-meal-card ${stale ? 'stale' : ''}`}>
      <div className="rough-meal-head">
        <p className="eyebrow">
          一餐搭配 {String(index + 1).padStart(2, '0')} ·{' '}
          {menu.dishCount
            ? `${menu.servings} 人 / ${menu.dishCount} 道菜${menu.containsStaple ? ' + 主食' : ''}`
            : `${menu.recipes.length} 道菜`}
        </p>
        <button
          className={`icon-button ${saved ? 'saved' : ''}`}
          aria-label={saved ? '取消收藏整餐' : '收藏整餐'}
          onClick={onFavorite}
          disabled={stale}
        >
          <Heart size={18} fill={saved ? 'currentColor' : 'none'} />
        </button>
      </div>
      <h3>{menu.recipes.map((r) => r.name).join(' + ')}</h3>
      <div className="meal-coverage">
        <strong>
          用到 {menu.used.length} / {menu.selected.length} 种已选食材
        </strong>
        <p>{menu.used.map((i) => i.name).join(' · ')}</p>
      </div>
      <ol className="rough-meal-dishes">
        {menu.recipes.map((r, i) => (
          <li key={r.id}>
            <span>{i + 1}</span>
            <div>
              <h4>{r.name}</h4>
              <p>{menuFoodIngredients(r).map(sourceIngredientName).join(' · ')}</p>
            </div>
          </li>
        ))}
      </ol>
      <span className={`stock-status ${menu.missing.length ? 'warning' : 'good'}`}>
        {menu.missing.length
          ? `需补 ${menu.missing.length} 种主食材：${menu.missing.map(sourceIngredientName).join('、')}`
          : '这套主食材已选齐 · 用量自行核对'}
      </span>
      <p className="field-note meal-staple">
        {menu.containsStaple
          ? '本套含米面等主食'
          : '本套不含米面主食，可按需另配（未计入已用食材）'}
      </p>
      <p className="field-note">
        {menu.unused.length
          ? `本套没用到：${menu.unused.map((i) => i.name).join('、')}；可留到下一餐。`
          : '这套搭配用到了全部已选食材。'}
      </p>
      <p className="field-note">
        另核对调料与葱姜蒜：
        {menu.seasonings.map(sourceIngredientName).join('、') || '按各菜原文确认'}
      </p>
      <div className="rough-meal-actions">
        <button className="secondary" onClick={onDetail}>
          查看整餐做法 <ArrowRight size={15} />
        </button>
        <button className="primary" disabled={stale} onClick={onPlan}>
          <Utensils size={15} />
          就吃这套
        </button>
      </div>
    </article>
  );
}
export function RoughMenuDetail({ menu }: { menu: RoughMenu }) {
  return (
    <section className="rough-meal-overview">
      <h3>这一餐用到哪些食材</h3>
      {menu.dishCount && (
        <p>
          {menu.servings} 人份 · {menu.dishCount} 道菜{menu.containsStaple ? ' + 主食' : ''}
          。原文用量仅作参考，粗略模式不保证分量充足。
        </p>
      )}
      <p>
        用到 {menu.used.length} / {menu.selected.length} 种已选食材：
        {menu.used.map((i) => i.name).join('、')}。
      </p>
      {menu.unused.length > 0 && (
        <p className="field-note">留到下一餐：{menu.unused.map((i) => i.name).join('、')}。</p>
      )}
      <div className="source-ingredient-list">
        {menu.used.map((i) => (
          <span key={ingredientKey(i)}>{i.name}</span>
        ))}
      </div>
      {menu.missing.length > 0 && (
        <p className="notice">
          这套需要另备：{menu.missing.map(sourceIngredientName).join('、')}
          。主食材齐全的搭配不会列出缺料。
        </p>
      )}
      <p className="field-note">
        {menu.containsStaple
          ? '本套含米面等主食。'
          : '本套不含米面主食；如想搭配米饭或面条，请自行另备，未默认算作已有。'}
      </p>
      <p className="field-note">
        调料与葱姜蒜待核对：{menu.seasonings.map(sourceIngredientName).join('、') || '见各菜原文'}。
      </p>
      <p className="field-note">粗略模式只组合已有菜谱，不计分量、热量与整餐用时，也不扣减库存。</p>
    </section>
  );
}
