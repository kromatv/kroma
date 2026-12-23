import { useT } from '@kromatv/ui';
import type { SplashCover } from '@kromatv/ui/kit';
import { useEffect, useMemo, useState } from 'react';
import { useConnectionMaybe } from '#tv/shared/providers/connection';
import { ARTWORK_SCALE, useArtworkPref, useStoredPref } from '#tv/shared/settings/store';
import { coverOf, firstSplash, type KnownServers, serverUrls } from '#tv/shared/ui/splash-covers';

const NO_SERVER: KnownServers = { activeServerUrl: null, servers: [], discovered: [] };

/** The artwork of the sign-in screens, from whichever known server has some:
 * they show before any server is active. Empty until one answers. */
export function useSplashCovers(): SplashCover[] {
  const t = useT();
  const [artworkQuality] = useStoredPref(useArtworkPref());
  const scale = ARTWORK_SCALE[artworkQuality];
  const { activeServerUrl, servers, discovered } = useConnectionMaybe() ?? NO_SERVER;
  const urls = useMemo(
    () => serverUrls({ activeServerUrl, servers, discovered }),
    [activeServerUrl, servers, discovered],
  );

  const [covers, setCovers] = useState<SplashCover[]>([]);
  useEffect(() => {
    let live = true;
    void firstSplash(urls, () => live).then((entries) => {
      if (live && entries.length > 0) {
        setCovers(entries.map((entry) => coverOf(entry, { t, scale })));
      }
    });
    return () => {
      live = false;
    };
  }, [urls, t, scale]);
  return covers;
}
