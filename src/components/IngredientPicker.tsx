import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronRight, Plus, Search } from 'lucide-react';
import { ingredientKey } from '../domain/retrieval';
import { rankedIngredientGroups } from '../domain/ingredient-groups';
import type { RoughIngredient } from '../domain/source-types';
import type { Ingredient } from '../domain/types';
import { Modal } from './Modal';

export function IngredientPicker({
  selected,
  usage,
  disabled,
  onToggle,
  selectionMode = 'multiple',
}: {
  selected: RoughIngredient[];
  usage: Record<string, number>;
  disabled: boolean;
  onToggle: (name: string, id: string) => void;
  selectionMode?: 'multiple' | 'single';
}) {
  const groups = useMemo(() => rankedIngredientGroups(usage), [usage]);
  const [active, setActive] = useState<string>(),
    [query, setQuery] = useState(''),
    [columns, setColumns] = useState(3);
  const container = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) =>
      setColumns(Math.max(2, Math.min(5, Math.floor((entry.contentRect.width + 8) / 96)))),
    );
    if (container.current) observer.observe(container.current);
    return () => observer.disconnect();
  }, []);
  const chosen = new Set(selected.map(ingredientKey));
  const group = groups.find((g) => g.id === active);
  const button = (i: Ingredient) => {
    const checked = chosen.has(ingredientKey({ name: i.name, ingredientId: i.id }));
    return (
      <button
        type="button"
        key={i.id}
        title={i.name}
        className={checked ? 'is-selected' : ''}
        aria-pressed={checked}
        disabled={disabled}
        onClick={() => {
          onToggle(i.name, i.id);
          if (selectionMode === 'single') setActive(undefined);
        }}
      >
        {checked ? <Check size={15} /> : <Plus size={15} />}
        <span>{i.name}</span>
      </button>
    );
  };
  return (
    <>
      <div className="ingredient-category-list" ref={container}>
        <p className="field-note">常选的食材会排在每类前面</p>
        {groups
          .filter((g) => g.items.length)
          .map((g) => (
            <section className="ingredient-category" key={g.id} aria-label={g.name}>
              <div className="ingredient-category-heading">
                <h3>{g.name}</h3>
                <button
                  type="button"
                  className="text-button"
                  aria-label={`更多${g.name}`}
                  onClick={() => {
                    setActive(g.id);
                    setQuery('');
                  }}
                >
                  更多
                  <ChevronRight size={14} />
                </button>
              </div>
              <div
                className="rough-ingredient-options ingredient-preview"
                style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
              >
                {g.items.slice(0, columns).map(button)}
              </div>
            </section>
          ))}
      </div>
      {group && (
        <Modal title={`选择${group.name}`} onClose={() => setActive(undefined)} wide>
          <label className="search-box">
            <Search size={18} />
            <input
              aria-label={`搜索${group.name}`}
              placeholder="搜索名称或别名"
              value={query}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.preventDefault();
              }}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <div className="rough-ingredient-options ingredient-category-options">
            {group.items
              .filter((i) =>
                [i.name, ...i.aliases].some((name) =>
                  name.toLowerCase().includes(query.trim().toLowerCase()),
                ),
              )
              .map(button)}
          </div>
          <div className="category-picker-footer">
            <span>
              {selectionMode === 'single'
                ? '选择一种食材，再填写分量'
                : `已选 ${selected.length} 种`}
            </span>
            <button type="button" className="primary" onClick={() => setActive(undefined)}>
              {selectionMode === 'single' ? '返回分类' : '选好了'}
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
