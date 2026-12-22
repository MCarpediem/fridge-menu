import { Leaf, Scale } from 'lucide-react';
import type { RecipeMode } from '../domain/source-types';
export function ModeSwitcher({
  mode,
  onChange,
}: {
  mode: RecipeMode;
  onChange: (mode: RecipeMode) => void;
}) {
  return (
    <div className="recipe-mode-switch" aria-label="菜谱模式">
      <button aria-pressed={mode === 'rough'} onClick={() => onChange('rough')}>
        <Leaf size={18} />
        <span>
          粗略菜谱<small>只选食材，搭配一餐</small>
        </span>
      </button>
      <button aria-pressed={mode === 'fine'} onClick={() => onChange('fine')}>
        <Scale size={18} />
        <span>
          精细菜谱<small>分量、热量与库存管理</small>
        </span>
      </button>
    </div>
  );
}
