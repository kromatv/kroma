import type { BreakpointRuntime } from '#ui/core/breakpoint';
import { type ThemeRuntime, themedCache } from '#ui/core/theme';

/** Identity for versioned style caches; canonical state lives in the root. */
export interface StyleScope {
  readonly theme?: ThemeRuntime;
  readonly breakpoints?: BreakpointRuntime;
}
export const DEFAULT_STYLE_SCOPE: StyleScope = Object.freeze({});

const ENTRIES = 4096;

/** A cache of named values each styling root keeps for itself, emptied when its
 *  theme changes. */
export function scopedCache<T>(): (scope: StyleScope, key: string, make: () => T) => T {
  const roots = new WeakMap<StyleScope, ReturnType<typeof themedCache<T>>>();
  return (scope, key, make) => {
    let cache = roots.get(scope);
    if (!cache) {
      cache = themedCache<T>(ENTRIES, scope.theme);
      roots.set(scope, cache);
    }
    return cache(key, make);
  };
}
