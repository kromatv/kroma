import { useRequiredContext } from '@kromatv/ui/kit';
import { createContext, useContext, useSyncExternalStore } from 'react';
import type { Scene } from './move-stages';
import type { MoveStore } from './move-store';
import type { ScreenMove } from './screen-moves';

const OUTSIDE = 'a screen moves inside <TvNavProvider> only';

export const MoveStoreCtx = createContext<MoveStore | null>(null);
export const SceneCtx = createContext<Scene | null>(null);

export const useMoveStore = (): MoveStore => useRequiredContext(MoveStoreCtx, OUTSIDE);

/** The last move, from the press that asked for it on: null until there was one. */
export function useScreenMove(): ScreenMove | null {
  const { subscribe, now } = useMoveStore();
  return useSyncExternalStore(subscribe, now, now);
}

/** The key of the screen React has drawn in front. */
export const useDrawnKey = (): string | undefined => useContext(SceneCtx)?.front.key;
