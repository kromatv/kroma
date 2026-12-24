import type { Answers } from './route';

const PATIENCE_MS = 5000;

/** Asks `/api/health` through `fetchFn`, with no credential, for five seconds
 * at most. */
export function answersOver(fetchFn: typeof globalThis.fetch): Answers {
  return async (base) => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), PATIENCE_MS);
    try {
      const { ok } = await fetchFn(`${base}/api/health`, {
        cache: 'no-store',
        signal: ctrl.signal,
      });
      return ok;
    } catch {
      return false;
    } finally {
      clearTimeout(timer);
    }
  };
}
