import { useRequiredContext } from '@kromatv/ui/kit';
import { createContext, type ReactNode, useMemo } from 'react';
import type { StackEntry } from './nav-stack';
import type { RouteName, TvNav, TvRoutes } from './router';

/** The moves of the router, the same functions for as long as it is mounted. */
export interface NavMoves extends Pick<
  TvNav,
  'go' | 'reset' | 'replace' | 'swap' | 'home' | 'expect'
> {
  goFrom: <K extends RouteName>(key: string, name: K, params?: TvRoutes[K]) => void;
  pop: () => void;
  leave: () => void;
  canExit: boolean;
}

export const NavMovesCtx = createContext<NavMoves | null>(null);
/** The router as the screen around sees it. React redraws every reader of a
 *  context under a provider whose value changed, one nested in another provider
 *  of the same context included, so this one is not the router's own. */
export const EntryNavCtx = createContext<TvNav | null>(null);

/** The router as `entry` sees it: its own route, and Back from its own depth. */
export function navAt({ key, route, depth }: StackEntry, moves: NavMoves): TvNav {
  const { pop, leave, goFrom, ...rest } = moves;
  return {
    ...rest,
    route,
    depth,
    goFromHere: (name, params?) => goFrom(key, name, params),
    canGoBack: depth > 1,
    back: depth > 1 ? pop : leave,
  };
}

/** Gives a screen the router as it was when the screen was on top, so one kept
 *  behind another neither reads its route nor draws again as it changes. */
export function EntryNav({
  entry,
  children,
}: Readonly<{ entry: StackEntry; children: ReactNode }>) {
  const moves = useRequiredContext(NavMovesCtx, '<EntryNav> must be inside <TvNavProvider>');
  const nav = useMemo(() => navAt(entry, moves), [entry, moves]);
  return <EntryNavCtx.Provider value={nav}>{children}</EntryNavCtx.Provider>;
}
