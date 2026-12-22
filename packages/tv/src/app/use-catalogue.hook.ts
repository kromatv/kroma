import type { KromaClient } from '@kromatv/client';
import { normalizeServerUrl as norm, type SavedServer } from '@kromatv/client/accounts';
import type { MediaCard, ShowCard } from '@kromatv/client/media';
import { discoverServer } from '@kromatv/core';
import { useAccountStorage, useDirectConnection } from '@kromatv/ui';
import { useDeviceStore } from '@kromatv/ui/device-store';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { makeClient } from '#tv/shared/device/api-client';
import type { Connection } from '#tv/shared/providers/connection';
import type { ServerBrowse } from '#tv/app/server-browse';
import type { EventTap } from '#tv/shared/events/event-tap';
import { useCatalogueSync } from '#tv/app/use-catalogue-sync.hook';
import { useServerHealth } from '#tv/shared/health/use-server-health.hook';
import { createDeepLinks, createPreviewPublisher, type DeepLinks } from '#tv/shared/preview';
import { initialServers } from '#tv/shared/server';
import type { AppLink } from '#tv/shared/together/app-link';

type Status = 'discovering' | 'connecting' | 'ready' | 'error';

function serverLabel(servers: SavedServer[], url: string | null): string | null {
  if (!url) {
    return null;
  }
  const saved = servers.find((s) => s.url === norm(url));
  if (saved?.name) {
    return saved.name;
  }
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

/** What the catalogue hook exposes to the shell: the connection context value
 * plus the few handles the auth provider needs wired directly. */
export interface Catalogue {
  connection: Connection;
  client: KromaClient | null;
  activeServerUrl: string | null;
  setActiveServer: (url: string) => void;
  setSignedIn: (v: boolean) => void;
  events: EventTap;
  /** Opens a title as a launcher tile would. */
  openLink: (link: AppLink) => void;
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
  const storage = useDeviceStore();
  const {
    loadSession,
    saveServer: saveServerStore,
    forgetServer: forgetServerStore,
  } = useAccountStorage();
  const [ownedDeepLinks] = useState(createDeepLinks);
  const { readDeepLink, onDeepLink } = suppliedDeepLinks ?? ownedDeepLinks;
  const [publishPreview] = useState(createPreviewPublisher);
  // Read once, so the first client starts pointed at the right server with its
  // token applied and "Reprendre" does not flicker.
  const bootSession = useMemo(() => loadSession(), [loadSession]);
  const [servers, setServers] = useState<SavedServer[]>(() => initialServers(storage));
  const [activeServerUrl, setActiveServerUrl] = useState<string | null>(
    () => bootSession?.serverUrl ?? servers[0]?.url ?? null,
  );

  const client = useMemo<KromaClient | null>(() => {
    if (!activeServerUrl) {
      return null;
    }
    // No initial bearer: the auth provider exchanges the active account's access
    // token for a session token and calls `setAuthToken` (+ installs the refresh
    // handler) once the session belongs to this server.
    return makeClient(activeServerUrl, { shell: platform, artworkScale, storage });
  }, [activeServerUrl, artworkScale, storage]);
  const liveClient = useRef(client);
  useEffect(() => {
    liveClient.current = client;
  }, [client]);

  // Reported up by the auth provider once the session's bearer is live; gates
  // the catalogue + event stream so neither the signed-out picker nor a boot
  // still exchanging its token makes a request.
  const [signedIn, setSignedIn] = useState(false);
  const [status, setStatus] = useState<Status>(activeServerUrl ? 'connecting' : 'discovering');
  const [movies, setMovies] = useState<MediaCard[]>([]);
  const [shows, setShows] = useState<ShowCard[]>([]);
  const [error, setError] = useState('');
  const [discovering, setDiscovering] = useState(servers.length === 0);
  const [discovered, setDiscovered] = useState<string[]>([]);
  const [deepLink, setDeepLink] = useState<AppLink | null>(() => readDeepLink());

  const setActiveServer = useCallback((url: string) => setActiveServerUrl(norm(url)), []);

  const addServer = useCallback(
    (url: string, name?: string | null) => {
      const next = saveServerStore({ url, name });
      setServers(next);
      setActiveServerUrl(norm(url));
    },
    [saveServerStore],
  );

  const forgetServer = useCallback(
    (url: string) => {
      const u = norm(url);
      // Drop it from core storage (also clears its accounts + active session).
      forgetServerStore(u);
      const next = servers.filter((s) => s.url !== u);
      setServers(next);
      if (activeServerUrl && norm(activeServerUrl) === u) {
        setActiveServerUrl(next[0]?.url ?? null);
      }
    },
    [
      servers,
      activeServerUrl, // Drop it from core storage (also clears its accounts + active session).
      forgetServerStore,
    ],
  );

  const runDiscovery = useCallback(() => {
    let cancelled = false;
    // Discovery uses the backend supplied by this app root.
    void discoverServer({ browse })
      .catch(() => null)
      .then((found) => {
        if (cancelled) {
          return;
        }
        setDiscovering(false);
        if (found) {
          setDiscovered((d) => (d.includes(found) ? d : [...d, found]));
          // First-run bootstrap: no servers yet → adopt the discovered one.
          if (servers.length === 0) {
            addServer(found);
          }
        }
      });
    return () => {
      cancelled = true;
    };
  }, [servers.length, addServer, browse]);

  const discover = useCallback(() => {
    setDiscovering(true);
    const stop = runDiscovery();
    return () => {
      stop();
      setDiscovering(false);
    };
  }, [runDiscovery]);

  // No saved servers → auto-discover on the LAN (first run).
  const hasServers = servers.length > 0;
  const [hadServers, setHadServers] = useState(hasServers);
  if (hadServers !== hasServers) {
    setHadServers(hasServers);
    setDiscovering(!hasServers);
    if (hasServers) {
      setStatus((s) => (s === 'discovering' ? 'connecting' : s));
    }
  }

  useEffect(() => {
    if (servers.length === 0) {
      return runDiscovery();
    }
    return undefined;
  }, [servers.length, runDiscovery]);

  // Fetch the catalogue. `quiet` skips the status/error toggles (used by the live
  // refetch below no "connecting" flicker, keep current data on a transient error).
  const fetchCatalogue = useCallback(
    (c: KromaClient, quiet = false): Promise<void> =>
      Promise.all([c.media.movieCards(), c.media.showCards()])
        .then(([mvs, shs]) => {
          // A server switch mid-flight: the answer belongs to the server that has
          // just been left, so it must not become the catalogue on screen.
          if (liveClient.current !== c) {
            return;
          }
          setMovies(mvs);
          setShows(shs);
          if (!quiet) {
            setStatus('ready');
          }
        })
        .catch((err: unknown) => {
          if (liveClient.current !== c) {
            return;
          }
          if (!quiet) {
            setError(err instanceof Error ? err.message : String(err));
            setStatus('error');
          }
        }),
    [],
  );

  // Load the catalogue only once a profile is active the signed-out picker
  // stays silent (no /api/movies, /api/shows before sign-in).
  const loadingClient = signedIn ? client : null;
  const [loadedClient, setLoadedClient] = useState(loadingClient);
  if (loadedClient !== loadingClient) {
    setLoadedClient(loadingClient);
    if (loadingClient) {
      setStatus('connecting');
    }
  }

  useEffect(() => {
    if (client && signedIn) {
      void fetchCatalogue(client);
    }
  }, [client, signedIn, fetchCatalogue]);

  const direct = useDirectConnection(client, signedIn);

  const { online, recheck, serverVersion, compat } = useServerHealth(client, signedIn, () =>
    direct.recheck(),
  );

  const { activity, events } = useCatalogueSync(client, signedIn, fetchCatalogue, recheck);

  // Smart Hub preview (Samsung TV): keep the home-screen carousel in sync.
  useEffect(() => {
    if (status !== 'ready' || !client) {
      return undefined;
    }
    const id = setTimeout(() => void publishPreview(client, movies), 1500);
    return () => clearTimeout(id);
  }, [status, client, movies, publishPreview]);

  useEffect(() => onDeepLink(setDeepLink), [onDeepLink]);

  const connection = useMemo<Connection>(
    () => ({
      platform,
      status,
      servers,
      activeServerUrl,
      activeServerName: serverLabel(servers, activeServerUrl),
      error,
      online,
      serverVersion,
      compat,
      client,
      events,
      movies,
      shows,
      activity,
      discovering,
      discovered,
      deepLink,
      addServer,
      setActiveServer,
      discover,
      forgetServer,
      clearDeepLink: () => setDeepLink(null),
    }),
    [
      platform,
      status,
      servers,
      activeServerUrl,
      error,
      online,
      serverVersion,
      compat,
      client,
      events,
      movies,
      shows,
      activity,
      discovering,
      discovered,
      deepLink,
      addServer,
      setActiveServer,
      discover,
      forgetServer,
    ],
  );

  return {
    connection,
    client,
    activeServerUrl,
    setActiveServer,
    setSignedIn,
    events,
    openLink: setDeepLink,
  };
}
