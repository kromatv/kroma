// Each styling root owns its token store; KROMA is the immutable fallback.
//
// `setTheme` swaps the active theme and bumps a version; recipes, `styles()` and
// <Box> all check that version and re-resolve lazily on their next use, so a
// switch costs one rebuild per recipe actually rendered, not an eager sweep.

import { createListeners } from '#ui/core/listeners';
import { cascading, sameInStore } from '#ui/core/theme-cascade';
import { KROMA, type Theme } from '#ui/core/theme-create';
import { createThemeSheet } from '#ui/core/theme-sheet';
import { CSS_COLORS } from '#ui/core/tokens/css-palette';

export * from '#ui/core/theme-create';

export interface ThemeRuntime {
  activeTheme: () => Theme;
  /** Starts at 1 and moves with every swap the store takes: anything caching
   *  resolved styles keys on it, 0 or -1 meaning "never resolved". */
  themeVersion: () => number;
  /** Subscribes to theme swaps and returns the unsubscribe, as
   *  `useSyncExternalStore` wants it. */
  onThemeChange: (listener: () => void) => () => void;
  /**
   * Swaps the active theme, pinned: the store holds it as written, so every
   * resolved value is this theme's whatever the document's ground says. That is
   * what `KROMA_LIGHT` means on a browser, and the only shape a platform without
   * a cascade has.
   *
   * Reach for `applyTheme` on a browser instead, unless pinning is the point.
   */
  setTheme: (theme: Theme, light?: Theme) => void;
  /**
   * Applies a theme through the cascade where there is one: a theme that
   * restates nothing but colour, radius or a face costs one stylesheet write,
   * with no version bump and no render. Only one that moves what the store owns
   * re-renders the tree.
   *
   * `light` is the theme's paper half, for one that restates the ground itself;
   * without it the theme paints the same values in both grounds. Off the browser
   * this is `setTheme`.
   */
  applyTheme: (theme: Theme, light?: Theme) => void;
  attach: (host: HTMLElement, id: string) => () => void;
}

function createRestyler() {
  const { subscribe, notify } = createListeners();
  let count = 0;
  return {
    subscribe,
    count: () => count,
    restyle: () => {
      count += 1;
      notify();
    },
  };
}

const restyler = createRestyler();

/** Has every styling root on the page resolve its styles again. For a dev
 *  server, after a declaration changed. */
export const restyle = restyler.restyle;

function createThemeStore(initial: Theme) {
  const { subscribe, notify } = createListeners();
  let active = initial;
  let version = 1;
  return {
    hold: (theme: Theme): void => {
      active = theme;
      version += 1;
      notify();
    },
    activeTheme: () => active,
    themeVersion: () => version + restyler.count(),
    onThemeChange: (listener: () => void) => {
      const stops = [subscribe(listener), restyler.subscribe(listener)];
      return () => {
        for (const stop of stops) {
          stop();
        }
      };
    },
  };
}

/** Mutable theme state belongs to a mounted styling root. */
export function createThemeRuntime(initial: Theme = KROMA): ThemeRuntime {
  const sheet = createThemeSheet();
  const { hold, ...store } = createThemeStore(initial);
  // As it was handed over: the store reads restated values back as properties,
  // so what it holds cannot be what a swap is compared with.
  let applied = initial;
  let paper: Theme | undefined;

  const publish = (theme: Theme, light: Theme | undefined): void => {
    applied = theme;
    paper = light;
    sheet.publish(theme, light);
  };
  const setTheme = (theme: Theme, light?: Theme): void => {
    if (theme !== applied || theme !== store.activeTheme()) {
      publish(theme, light);
      hold(theme);
    }
  };
  const applyTheme = (theme: Theme, light?: Theme): void => {
    const inPlace = sameInStore(applied, theme);
    publish(theme, light);
    if (!inPlace) {
      hold(cascading(theme));
    }
  };
  const attach = (host: HTMLElement, id: string): (() => void) => {
    const detach = sheet.attach(host, id);
    sheet.publish(applied, paper);
    return detach;
  };
  return { ...store, setTheme, applyTheme: CSS_COLORS ? applyTheme : setTheme, attach };
}

export function activeTheme(runtime?: ThemeRuntime): Theme {
  return runtime?.activeTheme() ?? KROMA;
}
export function themeVersion(runtime?: ThemeRuntime): number {
  return runtime?.themeVersion() ?? 0;
}
export function themedCache<T>(
  limit: number,
  runtime?: ThemeRuntime,
): (key: string, make: () => T) => T {
  const entries = new Map<string, T>();
  let at = -1;
  return (key, make) => {
    const version = themeVersion(runtime);
    if (at !== version) {
      entries.clear();
      at = version;
    }
    const hit = entries.get(key);
    if (hit !== undefined) {
      return hit;
    }
    const made = make();
    if (entries.size < limit) {
      entries.set(key, made);
    }
    return made;
  };
}
export function themed<T>(
  make: (theme: Theme) => T,
  runtime?: ThemeRuntime,
): (owner?: ThemeRuntime) => T {
  const values = new WeakMap<object, { version: number; value: T }>();
  return (owner = runtime) => {
    const key = owner ?? KROMA;
    const version = themeVersion(owner);
    const cached = values.get(key);
    if (cached?.version === version) {
      return cached.value;
    }
    const value = make(activeTheme(owner));
    values.set(key, { version, value });
    return value;
  };
}
