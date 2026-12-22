import type { KromaClient } from '@kromatv/client';
import type { SavedServer } from '@kromatv/client/accounts';
import type { Activity } from '@kromatv/client/admin';
import type { MediaCard, ShowCard } from '@kromatv/client/media';
import type { CompatVerdict } from '@kromatv/core';
import { useRequiredContext } from '@kromatv/ui/kit';
import { createContext, type ReactNode, useContext } from 'react';
import type { EventTap } from '#tv/shared/events/event-tap';
import type { AppLink } from '#tv/shared/together/app-link';

export type ConnectStatus = 'discovering' | 'connecting' | 'ready' | 'error';

/** Multi-server connection state for the TV: the catalogue and `client` always
 * reflect the active server, `servers` and `discovered` drive the picker. */
export interface Connection {
  platform: string;
  status: ConnectStatus;
  servers: SavedServer[];
  activeServerUrl: string | null;
  activeServerName: string | null;
  error: string;
  online: boolean;
  serverVersion: string | null;
  compat: CompatVerdict;
  client: KromaClient | null;
  /** The event socket the app holds while signed in. */
  events: EventTap;
  movies: MediaCard[];
  shows: ShowCard[];
  activity: Activity | null;
  discovering: boolean;
  discovered: string[];
  deepLink: AppLink | null;
  addServer: (url: string, name?: string | null) => void;
  setActiveServer: (url: string) => void;
  discover: () => void;
  forgetServer: (url: string) => void;
  clearDeepLink: () => void;
}

const ConnectionCtx = createContext<Connection | null>(null);

export function ConnectionProvider({
  value,
  children,
}: Readonly<{
  value: Connection;
  children: ReactNode;
}>) {
  return <ConnectionCtx.Provider value={value}>{children}</ConnectionCtx.Provider>;
}

export function useConnection(): Connection {
  return useRequiredContext(
    ConnectionCtx,
    'useConnection() must be used inside <ConnectionProvider>',
  );
}

/** Like {@link useConnection}, but standing alone: `null` outside the
 * provider, for shared screens that component tests mount without the app
 * shell (the auth screens' splash artwork degrades to none). */
export function useConnectionMaybe(): Connection | null {
  return useContext(ConnectionCtx);
}
