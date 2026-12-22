import { recommend, type Recommendation } from '../domain/engine';
import { requiredDishCount } from '../domain/meal-size';
import type { Conditions, Lot } from '../domain/types';
export async function recommendAsync(
  conditions: Conditions,
  lots: Lot[],
  epoch: number,
  options: Parameters<typeof recommend>[3] = {},
): Promise<Recommendation> {
  if (requiredDishCount(conditions) === null || typeof Worker === 'undefined')
    return recommend(conditions, lots, epoch, options);
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./recommend-worker.ts', import.meta.url), {
      type: 'module',
    });
    worker.onmessage = (event) => {
      worker.terminate();
      if (event.data.error) reject(Error(event.data.error));
      else resolve(event.data.result);
    };
    worker.onerror = () => {
      worker.terminate();
      reject(Error('菜单计算遇到问题，请重试'));
    };
    worker.postMessage({ conditions, lots, epoch, options });
  });
}
