import { useState } from 'react';
import { ArrowRight, PackageOpen, RefreshCw } from 'lucide-react';
import { ingredientMap, recipes, findIngredientsByName } from '../data/catalog';
import { inventoryGaps, resourceNames, type Recommendation } from '../domain/engine';
import { grams, localDate, type Conditions, type Lot, type Menu } from '../domain/types';
import { roughIngredientsFromInventory } from '../services/rough';
import { Modal } from './Modal';
import { requiredDishCount, fineMenuSizeText } from '../domain/meal-size';
import { mealBalanceText } from '../domain/meal-balance';
export function FineEmptyState({
  result,
  conditions,
  lots,
  onChange,
  onDetail,
  onRough,
  onAdd,
  onExclude,
  onMapCustom,
}: {
  result: Recommendation;
  conditions: Conditions;
  lots: Lot[];
  onChange: (c: Conditions) => void;
  onDetail: (m: Menu) => void;
  onRough: () => void;
  onAdd: () => void;
  onExclude: (id: string) => void;
  onMapCustom: (name: string, id: string) => Promise<boolean>;
}) {
  const [pantryOpen, setPantryOpen] = useState(false),
    [draft, setDraft] = useState<string[]>([]),
    [exampleId, setExampleId] = useState(''),
    [mapping, setMapping] = useState<string>(),
    [mappingBusy, setMappingBusy] = useState(false);
  const exampleIndex = Math.max(
    0,
    result.closest.findIndex((x) => x.menu.id === exampleId),
  );
  const example = result.closest[exampleIndex],
    gaps = example ? inventoryGaps(example.menu) : undefined;
  const valid = lots.filter(
    (l) => l.quantityGrams !== 0 && (!l.plannedUseDate || l.plannedUseDate >= localDate()),
  );
  const custom = [...new Set(valid.filter((l) => !l.ingredientId).map((l) => l.customName))];
  const pantryChoices = [
    ...new Set([
      ...conditions.pantry,
      ...result.closest.flatMap((x) => inventoryGaps(x.menu).seasonings.map((m) => m.ingredientId)),
    ]),
  ].sort();
  const available = roughIngredientsFromInventory(lots);
  return (
    <div className="empty-results fine-empty">
      <PackageOpen size={32} />
      <h3>{result.total ? '符合条件的菜单已经全部展示' : '这些食材能搭菜，但暂未通过精细筛选'}</h3>
      <p>
        这里使用 {recipes.length}{' '}
        道精细配方，同时核对整餐用量、热量、时间和厨具。缺米面或油盐也会被排除。
      </p>
      {requiredDishCount(conditions) !== null && (
        <p className="notice">
          当前要求：{conditions.servings} 人，{requiredDishCount(conditions)} 道菜 +
          主食。没有符合条件时不会自动缩减成两道菜；可调整时间、补料，或主动修改菜数。
        </p>
      )}
      {example && (
        <section className="fine-gap-example">
          <p className="eyebrow">拿这套搭配具体看一看</p>
          <h4>{example.menu.recipes.map((r) => r.name).join(' + ')}</h4>
          <p className="fine-size-label">
            {example.menu.servings} 人份 · {fineMenuSizeText(example.menu.recipes)}
          </p>
          <p className="meal-balance">{mealBalanceText(example.menu.recipes)}</p>
          {gaps!.matchedMain.length > 0 && (
            <p>
              能用上：{gaps!.matchedMain.map((m) => ingredientMap[m.ingredientId].name).join('、')}
              。
            </p>
          )}
          {gaps!.main.length > 0 && (
            <p>
              <strong>还缺主食材：</strong>
              {gaps!.main
                .map((m) => `${ingredientMap[m.ingredientId].name} ${grams(m.missing!)}`)
                .join('、')}
              。
            </p>
          )}
          {gaps!.seasonings.length > 0 && (
            <p>
              <strong>未录入或数量不足的调料：</strong>
              {gaps!.seasonings
                .map((m) => `${ingredientMap[m.ingredientId].name} ${grams(m.missing!)}`)
                .join('、')}
              。
            </p>
          )}
          {example.errors.includes('厨具不满足') && (
            <p>
              <strong>缺少厨具：</strong>
              {[
                ...new Set(
                  example.menu.recipes
                    .flatMap((r) => r.requiredEquipment)
                    .filter((e) => !conditions.equipment.includes(e)),
                ),
              ]
                .map((e) => resourceNames[e])
                .join('、')}
              。
            </p>
          )}
          {example.errors.includes('热量范围') && (
            <p>
              这套约 {Math.round(example.menu.kcal / example.menu.servings)} 千卡 / 人，不在当前{' '}
              {conditions.calories?.[0]}–{conditions.calories?.[1]} 千卡范围内。
            </p>
          )}
          {example.errors.includes('整餐时间') && (
            <p>
              整餐约 {example.menu.minutes} 分钟，超过当前 {conditions.maxMinutes} 分钟上限。
            </p>
          )}
          {example.errors.some((e) =>
            ['忌口限制', '排除食材', '人数不支持', '营养数据缺失'].includes(e),
          ) && (
            <p>
              其他限制：
              {example.errors
                .filter((e) => ['忌口限制', '排除食材', '人数不支持', '营养数据缺失'].includes(e))
                .join('、')}
              。
            </p>
          )}
          <p className="field-note">这是缺口示例，还不符合当前条件，不是有效推荐。</p>
          <div className="fine-example-controls">
            <button
              className="secondary"
              disabled={result.closest.length < 2}
              onClick={() =>
                setExampleId(result.closest[(exampleIndex + 1) % result.closest.length].menu.id)
              }
            >
              <RefreshCw size={15} />
              换一套
            </button>
            <span className="field-note">
              {exampleIndex + 1} / {result.closest.length} 个缺口示例
            </span>
          </div>
          <div className="chips fine-avoid-ingredients">
            {gaps!.seasonings
              .filter((m) => !['oil', 'salt', 'sugar'].includes(m.ingredientId))
              .map((m) => (
                <button key={m.ingredientId} onClick={() => onExclude(m.ingredientId)}>
                  不用{m.ingredientId === 'curry' ? '咖喱' : ingredientMap[m.ingredientId].name}
                </button>
              ))}
          </div>
          <button className="text-button" onClick={() => onDetail(example.menu)}>
            查看这套的全部食材与做法 <ArrowRight size={14} />
          </button>
        </section>
      )}
      {custom.length > 0 && (
        <div className="notice custom-mapping-notice">
          {custom.map((name) => (
            <div key={name}>
              <p>“{name}”是之前保存的自定义食材，确认具体种类后即可参与精细匹配。</p>
              {findIngredientsByName(name).length > 0 ? (
                <button className="secondary" onClick={() => setMapping(name)}>
                  识别{name}
                </button>
              ) : (
                <p className="field-note">可在「我的食材」中编辑并关联标准名称。</p>
              )}
            </div>
          ))}
        </div>
      )}
      <section className="fine-empty-actions">
        <h4>想先看看这些食材能做什么？</h4>
        <p>可带入库存名称，按食材种类搭配整餐。粗略模式不沿用这里的分量、热量和时间筛选。</p>
        <button className="primary full" disabled={!available.length} onClick={onRough}>
          用这份库存粗略搭配 <ArrowRight size={16} />
        </button>
        <p className="field-note">
          将用当前 {available.length} 种可用库存重建粗略清单；精细库存数量和筛选条件保持原样。
        </p>
      </section>
      <div className="chips fine-fix-buttons">
        <button onClick={onAdd}>补录米面或其他食材</button>
        {pantryChoices.length > 0 && (
          <button
            onClick={() => {
              setDraft(conditions.pantry);
              setPantryOpen(true);
            }}
          >
            确认家里已有的调料
          </button>
        )}
        {!conditions.allowShopping && (
          <button onClick={() => onChange({ ...conditions, allowShopping: true })}>允许补买</button>
        )}
        {conditions.maxMinutes !== null && (
          <button onClick={() => onChange({ ...conditions, maxMinutes: null })}>
            调整为时间不限
          </button>
        )}
        {conditions.calories !== null && (
          <button onClick={() => onChange({ ...conditions, calories: null })}>
            调整为热量不限
          </button>
        )}
      </div>
      <details className="fine-filter-details">
        <summary>查看全部筛选统计与其他缺口示例</summary>
        <div className="diagnostic-tags">
          {Object.entries(result.diagnostics).map(([name, n]) => (
            <span key={name}>
              {name}：{n} 套
            </span>
          ))}
        </div>
        <p className="field-note">这些是可能重叠的排除计数，不是你缺少的食材数量。</p>
        {result.closest
          .filter((x) => x.menu.id !== example?.menu.id)
          .map(({ menu, errors }) => (
            <div className="near-menu" key={menu.id}>
              <strong>{menu.recipes.map((r) => r.name).join(' + ')}</strong>
              <p>未满足：{errors.join('、')}。</p>
              <p>
                缺料：
                {menu.matches
                  .filter((m) => m.missing)
                  .map((m) => `${ingredientMap[m.ingredientId].name} ${grams(m.missing!)}`)
                  .join('、') || '无已知缺料'}
              </p>
              <button className="text-button" onClick={() => onDetail(menu)}>
                查看食材与做法
              </button>
            </div>
          ))}
      </details>
      {mapping && (
        <Modal
          title={`把“${mapping}”关联到标准食材`}
          onClose={() => {
            if (!mappingBusy) setMapping(undefined);
          }}
        >
          <p className="notice">
            请选择实际的种类。所有同名批次一起关联，原数量、未知数量和计划使用日期都保留。
          </p>
          <div className="ingredient-mapping-options">
            {findIngredientsByName(mapping).map((i) => (
              <button
                key={i.id}
                className="secondary full"
                disabled={mappingBusy}
                onClick={async () => {
                  setMappingBusy(true);
                  try {
                    if (await onMapCustom(mapping, i.id)) setMapping(undefined);
                  } finally {
                    setMappingBusy(false);
                  }
                }}
              >
                关联为{i.name}
              </button>
            ))}
          </div>
        </Modal>
      )}
      {pantryOpen && (
        <Modal title="只勾选家里确实已有的调料" onClose={() => setPantryOpen(false)}>
          <p className="notice">
            勾选表示“默认有、数量待确认”，不会伪造克数。仍按配方计算热量，做完饭时需核对实际用量。
          </p>
          <div className="check-grid">
            {pantryChoices.map((id) => (
              <label key={id}>
                <input
                  type="checkbox"
                  checked={draft.includes(id)}
                  onChange={() =>
                    setDraft(draft.includes(id) ? draft.filter((x) => x !== id) : [...draft, id])
                  }
                />
                {ingredientMap[id]?.name || id}
              </label>
            ))}
          </div>
          <div className="modal-actions">
            <button className="secondary" onClick={() => setPantryOpen(false)}>
              取消
            </button>
            <button
              className="primary"
              onClick={() => {
                onChange({ ...conditions, pantry: draft });
                setPantryOpen(false);
              }}
            >
              应用调料确认
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
