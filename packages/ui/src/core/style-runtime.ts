import type { DeviceStore } from '#ui/lib/device/device-store';
import { type BreakpointRuntime, createBreakpointRuntime } from './breakpoint';
import type { StyleScope } from './style-scope';
import { createThemeRuntime, KROMA, KROMA_LIGHT, type Theme, type ThemeRuntime } from './theme';
import { readMode, resolveMode, type ThemeMode } from './theme-mode';
import { CSS_COLORS } from './tokens/css-palette';

export interface StyleRuntime extends StyleScope {
  readonly theme: ThemeRuntime;
  readonly breakpoints: BreakpointRuntime;
  styleScope: () => StyleScope;
  mode: () => ThemeMode;
  /** The mode a server renders with: it reads no visitor storage, so only a
   *  configured ground reaches it. What hydration must match. */
  serverMode: () => ThemeMode;
  setMode: (mode: ThemeMode) => void;
  onModeChange: (listener: () => void) => () => void;
}
export interface StyleRuntimeOptions {
  theme?: Theme;
  ground?: ThemeMode;
  designWidth?: number;
  deviceStore?: DeviceStore | null;
}

type Ground = Omit<StyleRuntime, 'breakpoints' | 'styleScope'>;

const houseTheme = (mode: ThemeMode) => (resolveMode(mode) === 'light' ? KROMA_LIGHT : KROMA);

function createGround(options: StyleRuntimeOptions): Ground {
  let { ground: mode = readMode(undefined, options.deviceStore) } = options;
  const { ground: rendered = 'system' } = options;
  const theme = createThemeRuntime(options.theme ?? (CSS_COLORS ? KROMA : houseTheme(mode)));
  const listeners = new Set<() => void>();
  return {
    theme,
    mode: () => mode,
    serverMode: () => rendered,
    setMode: (next) => {
      mode = next;
      if (!CSS_COLORS) {
        theme.setTheme(houseTheme(next));
      }
      for (const listener of listeners) {
        listener();
      }
    },
    onModeChange: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

function scopeReader(scope: Required<StyleScope>): () => StyleScope {
  let seen = -1;
  let snapshot: StyleScope = scope;
  return () => {
    const version = scope.theme.themeVersion();
    if (seen !== version) {
      snapshot = Object.freeze({ ...scope, theme: { ...scope.theme } });
      seen = version;
    }
    return snapshot;
  };
}

function groundOf(options: StyleRuntimeOptions, parent?: StyleRuntime): Ground {
  if (!parent || options.ground !== undefined) {
    return createGround(options);
  }
  return options.theme ? { ...parent, theme: createThemeRuntime(options.theme) } : parent;
}

/** One app or an explicit nested theme/width scope owns these stores. A nested
 *  scope that states no ground leaves the mode to the root around it, so a
 *  ground picked inside it reaches the whole app. */
export function createStyleRuntime(
  options: StyleRuntimeOptions = {},
  parent?: StyleRuntime,
): StyleRuntime {
  const ground = groundOf(options, parent);
  const breakpoints =
    parent && options.designWidth === undefined
      ? parent.breakpoints
      : createBreakpointRuntime(options.designWidth);
  const styleScope = scopeReader({ theme: ground.theme, breakpoints });
  return { ...ground, breakpoints, styleScope };
}
