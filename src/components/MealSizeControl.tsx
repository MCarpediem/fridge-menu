import { Users, Utensils } from 'lucide-react';
import type { Conditions } from '../domain/types';
import { suggestedDishCount } from '../domain/meal-size';
export function MealSizeControl({
  value,
  onChange,
}: {
  value: Pick<Conditions, 'servings' | 'dishCount'>;
  onChange: (patch: Partial<Conditions>) => void;
}) {
  return (
    <>
      <fieldset>
        <legend>
          <Users size={17} />
          几个人吃？
        </legend>
        <div className="segments people">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={value.servings === n}
              onClick={() => onChange({ servings: n })}
            >
              {n} <span>人</span>
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset className="dish-count-control">
        <legend>
          <Utensils size={17} />
          这餐做几道菜？
        </legend>
        <div className="chips">
          <button
            type="button"
            aria-pressed={value.dishCount == null}
            onClick={() => onChange({ dishCount: null })}
          >
            按人数安排
          </button>
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={value.dishCount === n}
              onClick={() => onChange({ dishCount: n })}
            >
              {n} 道菜
            </button>
          ))}
        </div>
        <p className="field-note">
          {value.servings} 人默认安排 {suggestedDishCount(value.servings)}{' '}
          道菜，主食另计；汤算一道菜。
          {value.servings <= 2 && value.dishCount == null
            ? '少人数也可推荐一道盖饭或面食成餐。'
            : ''}
        </p>
      </fieldset>
    </>
  );
}
