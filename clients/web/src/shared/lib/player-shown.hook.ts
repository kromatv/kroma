import { useRouterState } from '@tanstack/react-router';

const PLAYER = '/_app/_player';

/** Whether a page under the player's layout fills the window, which the
 *  catalogue's navigation then stands aside for. */
export function usePlayerShown(): boolean {
  return useRouterState({
    select: (state) => state.matches.some((match) => match.routeId === PLAYER),
  });
}
