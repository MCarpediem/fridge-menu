import { useRef, useState } from 'react';
import { Minus, Plus, Search } from 'lucide-react';
import {
  selectableIngredients,
  ingredientMap,
  searchIngredients,
  findIngredientsByName,
} from '../data/catalog';
import { saveLot } from '../services/storage';
import type { Lot } from '../domain/types';
import { Modal } from './Modal';
import { IngredientPicker } from './IngredientPicker';
import { useLiveQuery } from 'dexie-react-hooks';
import { readIngredientUsage } from '../services/ingredient-usage';
export function LotEditor({
  lot,
  onClose,
  onSaved,
}: {
  lot?: Lot;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(
      lot?.ingredientId
        ? ingredientMap[lot.ingredientId]?.name || lot.customName
        : lot?.customName || '',
    ),
    [selected, setSelected] = useState(lot?.ingredientId || ''),
    [amount, setAmount] = useState(lot?.quantityGrams?.toString() || ''),
    [unit, setUnit] = useState('克'),
    [date, setDate] = useState(lot?.plannedUseDate || ''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const ingredient = ingredientMap[selected];
  const amountInput = useRef<HTMLInputElement>(null);
  const usage = useLiveQuery(() => readIngredientUsage(), []) || {};
  function chooseIngredient(name: string, id: string) {
    setSelected(id);
    setName(name);
    setUnit('克');
    setError('');
    requestAnimationFrame(() => amountInput.current?.focus());
  }
  const conversion = ingredient?.unitConversions.find((u) => u.unit === unit);
  const amountStep = unit === '个' ? 0.5 : 0.1;
  const unitChoices = ['克', ...(ingredient?.unitConversions.map((u) => u.unit) || [])];
  function stepAmount(direction: number) {
    const input = amountInput.current;
    if (!input) return;
    if (direction > 0) input.stepUp();
    else input.stepDown();
    setAmount(input.value);
  }
  const actual =
    amount === '' ? null : Math.round(Number(amount) * (conversion?.grams || 1) * 10) / 10;
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError('请输入食材名称');
      return;
    }
    setBusy(true);
    try {
      const matches = findIngredientsByName(name);
      if (!selected && matches.length > 1)
        throw Error(`请选择具体种类：${matches.map((i) => i.name).join('、')}`);
      const exact = matches[0];
      await saveLot({
        id: lot?.id || crypto.randomUUID(),
        ingredientId: selected || exact?.id || null,
        customName: selected || exact ? '' : name.trim(),
        quantityGrams: actual,
        plannedUseDate: date || null,
        revision: lot?.revision || 0,
      });
      onSaved();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : '保存失败，请重试');
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal title={lot ? '编辑食材批次' : '给冰箱添点食材'} onClose={onClose} wide>
      <form onSubmit={submit} className="stack lot-editor">
        <label>
          食材名称
          <span className="input-icon">
            <Search size={17} />
            <input
              autoComplete="off"
              autoFocus
              required
              maxLength={80}
              placeholder="搜索名称或别名，如番茄、马铃薯"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setSelected('');
                setUnit('克');
              }}
            />
          </span>
        </label>
        {!selected && !name.trim() && (
          <IngredientPicker
            selected={[]}
            usage={usage}
            disabled={busy}
            onToggle={chooseIngredient}
            selectionMode="single"
          />
        )}
        {!selected && name.trim() && (
          <div className="ingredient-suggestions">
            {searchIngredients(name)
              .slice(0, 30)
              .map((i) => (
                <button type="button" key={i.id} onClick={() => chooseIngredient(i.name, i.id)}>
                  {i.name}
                  <small>
                    {i.catalogOrigin === 'recipe'
                      ? '菜谱食材'
                      : i.state === 'cooked'
                        ? '熟重'
                        : i.category}
                  </small>
                </button>
              ))}
          </div>
        )}
        {selected && (
          <div className="lot-selected-ingredient">
            <span>已选：{ingredient?.name || name}</span>
            <button
              type="button"
              className="text-button"
              onClick={() => {
                setSelected('');
                setName('');
                setUnit('克');
                setError('');
              }}
            >
              重新选择
            </button>
          </div>
        )}
        {!selected && findIngredientsByName(name).length > 1 && (
          <p className="notice">“{name}”有不同种类，请点选具体食材。不同品种和干鲜状态分别记录。</p>
        )}
        {name.trim() &&
          !selected &&
          !selectableIngredients.some(
            (i) => i.name === name.trim() || i.aliases.includes(name.trim()),
          ) && (
            <p className="notice">
              将保存为自定义食材。尚未映射标准食材，因此不参与推荐与营养计算。
            </p>
          )}
        <div className="inline-fields lot-quantity-fields">
          <div className="lot-amount-field">
            <label htmlFor="lot-amount">数量（可留空）</label>
            <div className="quantity-stepper">
              <button
                type="button"
                aria-label="减少数量"
                disabled={busy || (amount !== '' && Number(amount) <= 0)}
                onClick={() => stepAmount(-1)}
              >
                <Minus size={17} />
              </button>
              <input
                id="lot-amount"
                aria-label="数量"
                ref={amountInput}
                type="number"
                min="0"
                max="1000000"
                step={amountStep}
                placeholder="未知"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
              <button
                type="button"
                aria-label="增加数量"
                disabled={busy || Number(amount) >= 1000000}
                onClick={() => stepAmount(1)}
              >
                <Plus size={17} />
              </button>
            </div>
            {unit === '个' && <p className="field-note">每次增减半个：0.5、1、1.5…</p>}
          </div>
          <fieldset className="lot-unit-field">
            <legend>单位</legend>
            <div className="unit-options" role="radiogroup" aria-label="单位">
              {unitChoices.map((value, index) => (
                <button
                  type="button"
                  role="radio"
                  aria-checked={unit === value}
                  key={value}
                  disabled={busy}
                  onClick={() => setUnit(value)}
                  onKeyDown={(e) => {
                    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key))
                      return;
                    e.preventDefault();
                    const next =
                      (index +
                        (e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1) +
                        unitChoices.length) %
                      unitChoices.length;
                    setUnit(unitChoices[next]);
                    (e.currentTarget.parentElement?.children[next] as HTMLElement)?.focus();
                  }}
                >
                  <span>{value}</span>
                  <small>{value === '克' ? '按重量' : '按数量'}</small>
                </button>
              ))}
            </div>
          </fieldset>
        </div>
        {conversion && (
          <p className="notice">
            {ingredient.name} 1 {unit}约 {conversion.grams} 克可食部（估算）。
            {actual !== null ? `本次数量约 ${actual} 克。` : ''}可改用克填写实际重量。
          </p>
        )}
        {ingredient && ingredient.kcalPer100g === null && (
          <p className="field-note">
            该食材可记录数量，但暂未收录热量数据；相关菜谱只能在热量不限时参与精细计算，不会把未知热量算作
            0。
          </p>
        )}
        <p className="field-note">
          {ingredient?.state === 'unknown'
            ? '该名称来自菜谱，请按食材实际生熟状态填写可食重量。'
            : ingredient?.state === 'cooked'
              ? '此条目按熟重记录。'
              : '默认记录可食部生重；调味品等按商品状态记录。'}
          数量留空表示未知，0 表示已用完。
        </p>
        <label>
          计划使用日期（可选）
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <p className="field-note">
          这是你计划使用的日期，不是保质期或食品安全判断。过日期的批次默认不参与推荐。
        </p>
        {error && (
          <p role="alert" className="error-message">
            {error}
          </p>
        )}
        <button className="primary full" disabled={busy} type="submit">
          {busy ? '正在保存…' : lot ? '保存修改' : '加入我的食材'}
        </button>
      </form>
    </Modal>
  );
}
