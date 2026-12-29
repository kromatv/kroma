import type { KromaClient } from '@kromatv/client';
import { useDeviceStore } from '@kromatv/ui/device-store';
import { whenIdle } from '@kromatv/ui/kit';
import { useEffect, useMemo, useState } from 'react';
import type { ServerBrowse } from '#tv/app/server-browse';
import { useAppLink } from '#tv/app/use-app-link.hook';
import { useLiveServer } from '#tv/app/use-live-server.hook';
import { useLoadedTitles } from '#tv/app/use-loaded-titles.hook';
import { usePreviewRow } from '#tv/app/use-preview-row.hook';
import { useServerDiscovery } from '#tv/app/use-server-discovery.hook';
import { useServerList } from '#tv/app/use-server-list.hook';
import { makeClient } from '#tv/shared/device/api-client';
import type { EventTap } from '#tv/shared/events/event-tap';
import type { DeepLinks } from '#tv/shared/preview';
import type { Connection } from '#tv/shared/providers/connection';
import type { AppLink } from '#tv/shared/together/app-link';

/** What the catalogue hook exposes to the shell: the connection context value
 * plus the few handles the auth provider needs wired directly. */
export interface Catalogue {
  connection: Connection;
  client: KromaClient | null;
  activeServerUrl: string | null;
  setActiveServer: (url: string) => void;
  /** Called once the session's bearer is live. Nothing is asked of the server
   * before, by the signed-out picker or by a boot still exchanging its token. */
  setSignedIn: (v: boolean) => void;
  /** Whether the first screen is drawn. The whole library is read behind it. */
  isDrawn: boolean;
  /** Called once the first screen is drawn. */
  setIsDrawn: (isDrawn: boolean) => void;
  events: EventTap;
  /** Opens a title as a launcher tile would. */
  openLink: (link: AppLink) => void;
}

function useServerClient(url: string | null, shell: string, artworkScale?: () => number) {
  const storage = useDeviceStore();
  return useMemo<KromaClient | null>(
    () => (url ? makeClient(url, { shell, artworkScale, storage }) : null),
    [url, shell, artworkScale, storage],
  );
}

/** How long the whole library may wait for the first screen to be drawn in full. */
const REST_WITHIN_MS = 3000;

function useBootStage() {
  const [signedIn, setSignedIn] = useState(false);
  const [isDrawn, setIsDrawn] = useState(false);
  const [isAtRest, setIsAtRest] = useState(false);
  useEffect(
    () => (isDrawn ? whenIdle(() => setIsAtRest(true), REST_WITHIN_MS) : undefined),
    [isDrawn],
  );
  return { signedIn, setSignedIn, isDrawn, setIsDrawn, isAtRest };
}

/** Owns the TV's multi-server connection + catalogue state: discovery, the
 * active client, the movies/shows catalogue, the live event stream, Smart-Hub
 * preview publishing and deep links. */
export function useCatalogue(
  platform: string,
  browse?: ServerBrowse,
  suppliedDeepLinks?: DeepLinks,
  artworkScale?: () => number,
): Catalogue {
  const list = useServerList();
  const { activeServerUrl, setActiveServer } = list;
  const client = useServerClient(activeServerUrl, platform, artworkScale);
  const stage = useBootStage();
  const discovery = useServerDiscovery(list, browse);
  const { link, openLink } = useAppLink(suppliedDeepLinks);
  const { signedIn, isAtRest } = stage;
  const areTitlesNeeded = signedIn && (isAtRest || link.deepLink !== null);
  const { loaded, refresh } = useLoadedTitles(areTitlesNeeded ? client : null);
  const live = useLiveServer(client, { signedIn, refresh });
  usePreviewRow(client, loaded);

  const { movies, shows } = loaded;
  const known = { platform, client, movies, shows };
  const connection: Connection = { ...known, ...list, ...discovery, ...live, ...link };
  const { events } = live;
  return { ...stage, connection, client, activeServerUrl, setActiveServer, events, openLink };
}
