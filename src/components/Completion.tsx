import { useState } from 'react';
import { ingredientMap } from '../data/catalog';
import { matchInventory } from '../domain/engine';
import { type Lot, type Plan, grams, localDate } from '../domain/types';
import { completeMeal, type Usage } from '../services/storage';
import { Modal } from './Modal';
function BatchAllocations({
  lots,
  usage,
  onChange,
}: {
  lots: Lot[];
  usage: Usage;
  onChange: (v: NonNullable<Usage['allocations']>) => void;
}) {
  if (lots.length < 2) return null;
  return (
    <details className="batch-allocations">
      <summary>调整批次分配（默认优先较早使用日期）</summary>
      <p>填入指定批次用量，留空的批次继续按日期自动分配。0 表示这批不用。</p>
      {lots.map((lot, index) => (
        <label key={lot.id}>
          批次 {index + 1} · {lot.plannedUseDate || '无日期'} · 可用 {grams(lot.quantityGrams!)}
          <input
            aria-label={`批次 ${index + 1} 指定用量`}
            type="number"
            min="0"
            max={lot.quantityGrams!}
            step="0.1"
            placeholder="自动分配"
            value={usage.allocations?.find((a) => a.lotId === lot.id)?.grams ?? ''}
            onChange={(e) => {
              const other = (usage.allocations || []).filter((a) => a.lotId !== lot.id);
              onChange(
                e.target.value === ''
                  ? other
                  : [...other, { lotId: lot.id, grams: Number(e.target.value) }],
              );
            }}
          />
        </label>
      ))}
    </details>
  );
}
export function Completion({
  plan,
  lots,
  pantry,
  epoch,
  onClose,
  onDone,
}: {
  plan: Plan;
  lots: Lot[];
  pantry: string[];
  epoch: number;
  onClose: () => void;
  onDone: () => void;
}) {
  const [initialEpoch] = useState(epoch),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const [usages, setUsages] = useState<Usage[]>(() =>
    Object.entries(plan.snapshot.requirements).map(([ingredientId, amount]) => ({
      ingredientId,
      actual: Math.round(amount * 10) / 10,
      purchased: 0,
      unknown: 'remaining',
    })),
  );
  const matches = matchInventory(plan.snapshot.requirements, lots, pantry);
  function update(id: string, patch: Partial<Usage>) {
    setUsages(usages.map((u) => (u.ingredientId === id ? { ...u, ...patch } : u)));
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await completeMeal(plan.id, usages, initialEpoch);
      onDone();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : '保存失败，库存未改变，请重试');
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal title="做完了，核对一下实际用量" onClose={onClose} wide>
      <form onSubmit={submit}>
        <p className="notice">
          确认后才扣减库存。补买数量会先加入库存，再按实际消耗扣减；不会扣成负数。
        </p>
        {initialEpoch !== epoch && (
          <p role="alert" className="error-message">
            库存刚刚有变化。请关闭窗口后重新打开核对。
          </p>
        )}
        <div className="usage-list">
          {usages.map((u) => {
            const m = matches.find((m) => m.ingredientId === u.ingredientId)!;
            return (
              <fieldset className="usage-row" key={u.ingredientId}>
                <legend>
                  {ingredientMap[u.ingredientId]?.name || u.ingredientId}
                  <small>
                    {' '}
                    已知库存 {grams(m.available)}
                    {m.status === 'unknown' ? '，另有未知数量' : ''}
                  </small>
                </legend>
                <div className="inline-fields">
                  <label>
                    实际用了（克）
                    <input
                      aria-label={`${ingredientMap[u.ingredientId]?.name}实际用量`}
                      type="number"
                      min="0"
                      max="1000000"
                      step="0.1"
                      required
                      value={Number.isNaN(u.actual) ? '' : u.actual}
                      onChange={(e) =>
                        update(u.ingredientId, {
                          actual: e.target.value === '' ? NaN : Number(e.target.value),
                        })
                      }
                    />
                  </label>
                  <label>
                    本次补买（克）
                    <input
                      aria-label={`${ingredientMap[u.ingredientId]?.name}补买数量`}
                      type="number"
                      min="0"
                      max="1000000"
                      step="0.1"
                      required
                      value={Number.isNaN(u.purchased) ? '' : u.purchased}
                      onChange={(e) =>
                        update(u.ingredientId, {
                          purchased: e.target.value === '' ? NaN : Number(e.target.value),
                        })
                      }
                    />
                  </label>
                </div>
                <BatchAllocations
                  lots={lots.filter(
                    (l) =>
                      l.ingredientId === u.ingredientId &&
                      l.quantityGrams !== null &&
                      l.quantityGrams > 0 &&
                      (!l.plannedUseDate || l.plannedUseDate >= localDate()),
                  )}
                  usage={u}
                  onChange={(allocations) => update(u.ingredientId, { allocations })}
                />
                {m.status === 'unknown' && (
                  <>
                    <label>
                      未知数量的处理
                      <select
                        value={typeof u.unknown === 'number' ? 'weight' : u.unknown}
                        onChange={(e) =>
                          update(u.ingredientId, {
                            unknown:
                              e.target.value === 'weight'
                                ? Math.max(0, u.actual - m.available)
                                : (e.target.value as 'remaining' | 'usedup'),
                          })
                        }
                      >
                        <option value="remaining">本次用后仍有，余量继续标为未知</option>
                        <option value="usedup">本次用完了，余量设为 0</option>
                        <option value="weight">补录消耗前的未知批次重量</option>
                      </select>
                    </label>
                    {typeof u.unknown === 'number' && (
                      <label>
                        该未知批次消耗前共有（克）
                        <input
                          type="number"
                          min="0"
                          max="1000000"
                          step="0.1"
                          required
                          value={Number.isNaN(u.unknown) ? '' : u.unknown}
                          onChange={(e) =>
                            update(u.ingredientId, {
                              unknown: e.target.value === '' ? NaN : Number(e.target.value),
                            })
                          }
                        />
                      </label>
                    )}
                  </>
                )}
              </fieldset>
            );
          })}
        </div>
        {error && (
          <p role="alert" className="error-message">
            {error}
          </p>
        )}
        <button className="primary full" type="submit" disabled={busy || initialEpoch !== epoch}>
          {busy ? '正在保存…' : '确认用量，完成这餐'}
        </button>
      </form>
    </Modal>
  );
}
