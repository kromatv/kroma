import type { KromaClient } from '@kromatv/client';
import type { ContinueItem } from '@kromatv/client/media';
import { useRequiredContext } from '@kromatv/ui/kit';
import { createContext, type ReactNode, useEffect, useMemo, useRef } from 'react';
import { buildWatchNext } from '#tv/shared/launcher/cards';
import { type LauncherBackend, useLauncherBackend } from '#tv/shared/launcher/launcher';
import { useSignedInState } from '#tv/shared/providers/signed-in-state.hook';

interface Continue {
  items: ContinueItem[];
  refresh: () => void;
  /** Asks for the list again when a screen that shows it opens. */
  revisit: () => void;
}

const ContinueCtx = createContext<Continue | null>(null);

const NOTHING: ContinueItem[] = [];

const continueWatching = (client: KromaClient) => client.playback.continueWatching();

// The same list twice races the launcher's sync into duplicate rows.
function useWatchNextRow(items: ContinueItem[], client: KromaClient | null): void {
  const launcher = useLauncherBackend();
  const last = useRef<{ backend: LauncherBackend; json: string } | null>(null);
  useEffect(() => {
    if (!launcher || !client) {
      return;
    }
    const json = JSON.stringify(buildWatchNext(items, client));
    if (last.current?.backend === launcher && last.current.json === json) {
      return;
    }
    last.current = { backend: launcher, json };
    launcher.setContinueWatching(json);
  }, [items, client, launcher]);
}

export function ContinueProvider({ children }: Readonly<{ children: ReactNode }>) {
  const { state: items, client, refresh, revisit } = useSignedInState(continueWatching, NOTHING);
  useWatchNextRow(items, client);
  const value = useMemo<Continue>(() => ({ items, refresh, revisit }), [items, refresh, revisit]);
  return <ContinueCtx.Provider value={value}>{children}</ContinueCtx.Provider>;
}

export function useContinue(): Continue {
  return useRequiredContext(ContinueCtx, 'useContinue() must be used inside <ContinueProvider>');
}
