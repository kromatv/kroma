// A browser that composites `backdrop-filter` on the CPU pays for every frosted control on screen.

import { KitProvider, useRequiredContext } from '@kromatv/ui/kit';
import {
  createContext,
  createElement,
  type ReactNode,
  useCallback,
  useMemo,
  useState,
} from 'react';
import { tryStorage } from '#web/shared/lib/device/try-storage';

const KEY = 'kroma:blur';
export const getBlurPref = (): boolean => tryStorage(() => localStorage.getItem(KEY)) !== 'off';
const Context = createContext<readonly [boolean, (on: boolean) => void] | null>(null);
export function BlurPreferenceProvider({ children }: { children: ReactNode }) {
  const [enabled, setEnabled] = useState(getBlurPref);
  const set = useCallback((next: boolean) => {
    setEnabled(next);
    tryStorage(() => localStorage.setItem(KEY, next ? 'on' : 'off'));
  }, []);
  const value = useMemo(() => [enabled, set] as const, [enabled, set]);
  const config = useMemo(() => ({ frostEnabled: enabled }), [enabled]);
  return createElement(
    Context.Provider,
    { value },
    createElement(KitProvider, { config }, children),
  );
}
export function useBlurPreference(): readonly [boolean, (on: boolean) => void] {
  return useRequiredContext(Context, 'Blur preferences require BlurPreferenceProvider');
}
