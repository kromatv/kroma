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

const openingMode = ({ ground, deviceStore }: StyleRuntimeOptions, parent?: StyleRuntime) =>
  ground ?? parent?.mode() ?? readMode(undefined, deviceStore);

function createGround(options: StyleRuntimeOptions, parent?: StyleRuntime): Ground {
  let mode = openingMode(options, parent);
  const rendered = options.ground ?? parent?.serverMode() ?? 'system';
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
      snapshot = Object.freeze({ ...scope });
      seen = version;
    }
    return snapshot;
  };
}

/** One app or an explicit nested theme/width scope owns these stores. */
export function createStyleRuntime(
  options: StyleRuntimeOptions = {},
  parent?: StyleRuntime,
): StyleRuntime {
  const plain = options.theme === undefined && options.ground === undefined;
  const ground = parent && plain ? parent : createGround(options, parent);
  const breakpoints =
    parent && options.designWidth === undefined
      ? parent.breakpoints
      : createBreakpointRuntime(options.designWidth);
  const styleScope = scopeReader({ theme: ground.theme, breakpoints });
  return { ...ground, breakpoints, styleScope };
}
