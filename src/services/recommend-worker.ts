import { recommend } from '../domain/engine';
const worker = globalThis as unknown as {
  onmessage: (event: MessageEvent) => void;
  postMessage: (value: unknown) => void;
};
worker.onmessage = (event) => {
  try {
    const { conditions, lots, epoch, options } = event.data;
    worker.postMessage({ result: recommend(conditions, lots, epoch, options) });
  } catch (error) {
    worker.postMessage({ error: error instanceof Error ? error.message : '推荐计算失败' });
  }
};
