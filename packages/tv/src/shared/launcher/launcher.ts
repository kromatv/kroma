// JSON strings, so a provider can compare two payloads with `===`. Without a backend both calls do
// nothing.

import type { FocusHandle } from '@kromatv/ui/kit';
import { type ComponentType, createContext, type RefObject, useContext } from 'react';

export interface LauncherBackend {
  // JSON array of `{id,title,subtitle?,imageUrl?,backdropUrl?,progressMs,
  // durationMs,kind,showId?,updatedAtMs}`; `[]` clears it.
  setContinueWatching: (json: string) => void;
  // JSON array of `{title, items:[{id,title,subtitle?,imageUrl?,backdropUrl?,
  // kind}]}` in display order; `[]` clears them.
  setHomeChannel: (json: string) => void;
  // Every icon the app can have in the launcher, to choose one from. Left out
  // where the system never changes an app's icon.
  AppIcons?: ComponentType<{ entry: RefObject<FocusHandle | null> }>;
}

const Context = createContext<LauncherBackend | null>(null);
export const LauncherProvider = Context.Provider;

export function useLauncherBackend(): LauncherBackend | null {
  return useContext(Context);
}
