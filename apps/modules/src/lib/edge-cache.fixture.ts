import { vi } from 'vitest';

export function stubEdgeCache(): Map<string, Response> {
  const store = new Map<string, Response>();
  vi.stubGlobal('caches', {
    default: {
      match: async (key: string) => store.get(key)?.clone(),
      put: async (key: string, res: Response) => {
        store.set(key, res);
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
