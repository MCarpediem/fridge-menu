import { useState } from 'react';
import { ChevronDown, Clock3, Flame, SlidersHorizontal, Users } from 'lucide-react';
import { ingredients } from '../data/catalog';
import { resourceNames } from '../domain/engine';
import type { Conditions, Resource } from '../domain/types';
export function ConditionsForm({
  value,
  onChange,
  compact = false,
}: {
  value: Conditions;
  onChange: (c: Conditions) => void;
  compact?: boolean;
}) {
  const [more, setMore] = useState(compact),
    [custom, setCustom] = useState(
      !!value.calories &&
        ![
          [400, 600],
          [600, 800],
          [800, 1000],
        ].some((p) => JSON.stringify(p) === JSON.stringify(value.calories)),
    );
  const update = (patch: Partial<Conditions>) => onChange({ ...value, ...patch });
  const toggle = (key: 'equipment' | 'excluded' | 'allergens' | 'pantry', id: string) =>
    update({
      [key]: value[key].includes(id as never)
        ? value[key].filter((v) => v !== id)
        : [...value[key], id],
    } as Partial<Conditions>);
  return (
    <div className="conditions">
      <fieldset>
        <legend>
          <Users size={17} /> 几个人吃？
        </legend>
        <div className="segments people">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={value.servings === n}
              onClick={() => update({ servings: n })}
            >
              {n} <span>人</span>
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend>
          <Flame size={17} /> 每人一餐热量 <span className="legend-hint">千卡</span>
        </legend>
        <div className="chips">
          {[
            [400, 600],
            [600, 800],
            [800, 1000],
          ].map((p) => (
            <button
              key={p[0]}
              aria-pressed={!custom && JSON.stringify(value.calories) === JSON.stringify(p)}
              onClick={() => {
                setCustom(false);
                update({ calories: p as [number, number] });
              }}
            >
              {p[0]}–{p[1]}
            </button>
          ))}
          <button
            aria-pressed={custom}
            onClick={() => {
              setCustom(true);
              update({ calories: value.calories || [400, 600] });
            }}
          >
            自定义
          </button>
          <button
            aria-pressed={value.calories === null}
            onClick={() => {
              setCustom(false);
              update({ calories: null });
            }}
          >
            不限
          </button>
        </div>
        {custom && (
          <div className="inline-fields">
            <label>
              最低千卡
              <input
                aria-label="最低千卡"
                type="number"
                min="1"
                max="10000"
                value={Number.isFinite(value.calories?.[0]) ? value.calories![0] : ''}
                onChange={(e) =>
                  update({
                    calories: [
                      e.target.value === '' ? NaN : Number(e.target.value),
                      value.calories?.[1] || 600,
                    ],
                  })
                }
              />
            </label>
            <span>至</span>
            <label>
              最高千卡
              <input
                aria-label="最高千卡"
                type="number"
                min="1"
                max="10000"
                value={Number.isFinite(value.calories?.[1]) ? value.calories![1] : ''}
                onChange={(e) =>
                  update({
                    calories: [
                      value.calories?.[0] || 400,
                      e.target.value === '' ? NaN : Number(e.target.value),
                    ],
                  })
                }
              />
            </label>
          </div>
        )}
        <p className="field-note">仅为筛选预设，不是个体营养建议</p>
      </fieldset>
      <fieldset>
        <legend>
          <Clock3 size={17} /> 留多少时间做饭？
        </legend>
        <div className="segments time">
          {[15, 30, 45, 60, null].map((t) => (
            <button
              key={String(t)}
              aria-pressed={value.maxMinutes === t}
              onClick={() => update({ maxMinutes: t })}
            >
              {t === null ? (
                '不限'
              ) : (
                <>
                  {t}
                  <span> 分钟</span>
                </>
              )}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend>食材怎么安排？</legend>
        <div className="mode-options">
          <button
            aria-pressed={!value.allowShopping}
            onClick={() => update({ allowShopping: false })}
          >
            <span className="radio-dot" />
            <span>
              只用现有食材<small>少跑一趟，就地取材</small>
            </span>
          </button>
          <button
            aria-pressed={value.allowShopping}
            onClick={() => update({ allowShopping: true })}
          >
            <span className="radio-dot" />
            <span>
              允许补买一点<small>给今天多一些选择</small>
            </span>
          </button>
        </div>
        {value.allowShopping && (
          <label className="buy-limit">
            最多补买
            <select
              value={value.maxMissing}
              onChange={(e) => update({ maxMissing: Number(e.target.value) })}
            >
              {[1, 2, 3].map((n) => (
                <option key={n} value={n}>
                  {n} 种食材
                </option>
              ))}
            </select>
          </label>
        )}
      </fieldset>
      <button className="more-button" onClick={() => setMore(!more)} aria-expanded={more}>
        <span>
          <SlidersHorizontal size={16} /> 更多条件 <small>忌口 · 厨具 · 优先消耗</small>
        </span>
        <ChevronDown size={17} className={more ? 'rotate' : ''} />
      </button>
      {more && (
        <div className="more-panel">
          <fieldset>
            <legend>可用厨具（单人操作）</legend>
            <div className="check-grid">
              {(['burner', 'wok', 'riceCooker', 'oven', 'pot'] as Resource[]).map((r) => (
                <label key={r}>
                  <input
                    type="checkbox"
                    checked={value.equipment.includes(r)}
                    onChange={() => toggle('equipment', r)}
                  />
                  {resourceNames[r]}
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend>过敏与忌口</legend>
            <div className="check-grid">
              {['蛋', '乳', '大豆', '小麦', '甲壳类', '鱼', '软体水产', '花生', '坚果', '芝麻'].map(
                (a) => (
                  <label key={a}>
                    <input
                      type="checkbox"
                      checked={value.allergens.includes(a)}
                      onChange={() => toggle('allergens', a)}
                    />
                    {a}
                  </label>
                ),
              )}
            </div>
            <p className="field-note">标签可能不涵盖复合配料与交叉接触，请另行核对包装。</p>
          </fieldset>
          <label>
            排除食材
            <select
              aria-label="添加排除食材"
              value=""
              onChange={(e) => {
                if (e.target.value) toggle('excluded', e.target.value);
              }}
            >
              <option value="">选择不想吃的食材</option>
              {ingredients
                .filter((i) => !value.excluded.includes(i.id))
                .map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.name}
                  </option>
                ))}
            </select>
          </label>
          <div className="chips small-chips">
            {value.excluded.map((id) => (
              <button key={id} onClick={() => toggle('excluded', id)}>
                {ingredients.find((i) => i.id === id)?.name || id} ×
              </button>
            ))}
          </div>
          <label className="check-line">
            <input
              type="checkbox"
              checked={value.prioritizeSoon}
              onChange={(e) => update({ prioritizeSoon: e.target.checked })}
            />
            优先消耗计划近期使用的食材
          </label>
          {compact && (
            <fieldset>
              <legend>常备调料 · 默认有，数量待确认</legend>
              <div className="check-grid">
                {ingredients
                  .filter((i) => i.category === '调味品')
                  .map((i) => (
                    <label key={i.id}>
                      <input
                        type="checkbox"
                        checked={value.pantry.includes(i.id)}
                        onChange={() => toggle('pantry', i.id)}
                      />
                      {i.name}
                    </label>
                  ))}
              </div>
            </fieldset>
          )}
        </div>
      )}
    </div>
  );
}
