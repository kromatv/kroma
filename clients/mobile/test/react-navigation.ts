import { createContext } from 'react';

interface FocusedRoute {
  state?: { index?: number; routes: readonly { name: string }[] };
}

export const HeaderHeightContext = createContext<number | undefined>(undefined);
export const HeaderShownContext = createContext(false);

export const getFocusedRouteNameFromRoute = ({ state }: FocusedRoute) =>
  state?.routes[state.index ?? 0]?.name;
