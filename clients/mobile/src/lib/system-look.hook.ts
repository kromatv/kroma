import { useStyleRuntime } from '@kromatv/ui/kit';
import { useEffect, useSyncExternalStore } from 'react';
import { Appearance, Platform } from 'react-native';

/** Tells the phone which ground the app was put on, so that what the system
 *  draws over it, a keyboard, a menu or an alert, is as dark or as light. An
 *  app left to follow the phone states nothing. */
export function useSystemLook(): void {
  const runtime = useStyleRuntime();
  const mode = useSyncExternalStore(runtime.onModeChange, runtime.mode);
  useEffect(() => {
    if (Platform.OS !== 'web') {
      Appearance.setColorScheme(mode === 'system' ? 'unspecified' : mode);
    }
  }, [mode]);
}
