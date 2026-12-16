import { useSyncExternalStore } from 'react';
import { Appearance } from 'react-native';
import { onPaper } from './ground-shade';
import { useStyleRuntime } from './style-context';
import { resolveMode } from './theme-mode';
import { CSS_COLORS } from './tokens/css-palette';
import { useTheme } from './use-theme.hook';

type Ground = 'light' | 'dark';

function watchSystem(changed: () => void): () => void {
  const watch = Appearance.addChangeListener(changed);
  return () => watch.remove();
}

const systemGround = (): Ground => resolveMode('system');
const serverGround = (): Ground => 'dark';

/** The ground this styling root paints on right now, for a colour that is not
 *  a token, such as a brand's own. A browser paints both grounds through the
 *  cascade, so there it is the mode the page states, or the system's while it
 *  states none; a device wears one theme at a time, so there it is that
 *  theme's, which a scope may pin whatever the person chose. */
export function useGround(): Ground {
  const runtime = useStyleRuntime();
  const theme = useTheme();
  const mode = useSyncExternalStore(runtime.onModeChange, runtime.mode, runtime.serverMode);
  const system = useSyncExternalStore(watchSystem, systemGround, serverGround);
  if (!CSS_COLORS) {
    return onPaper(theme) ? 'light' : 'dark';
  }
  return mode === 'system' ? system : mode;
}
