import { vi } from 'vitest';

export function stubEdgeCache(): Map<string, Response> {
  const store = new Map<string, Response>();
  vi.stubGlobal('caches', {
    default: {
      match: (key: string) => Promise.resolve(store.get(key)?.clone()),
      put: (key: string, res: Response) => {
        store.set(key, res);
        return Promise.resolve();
      },
    },
  });
  return store;
}

export function background() {
  const pending: Promise<unknown>[] = [];
  return {
    waitUntil: (p: Promise<unknown>) => {
      pending.push(p);
    },
    settled: () => Promise.all(pending),
  };
}
