import { useFormat } from '@kromatv/ui';
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo } from 'react';
import { Alert } from 'react-native';
import { useT } from '#mobile/lib/i18n';
import { useClient } from '#mobile/lib/session';
import { useDownloads } from './downloads';
import type { DownloadEntry } from './store';
import { clearOnArrival, entriesBytes, removeEach, watchedEntries } from './watched';

/** The account's downloads of titles it has watched. */
export function useWatchedDownloads(): DownloadEntry[] {
  const client = useClient();
  const { entries } = useDownloads();
  const watched = useQuery(client.query.playback.watched()).data;
  return useMemo(() => watchedEntries(entries, watched ?? []), [entries, watched]);
}

/** Asks whether to delete `found`, with the space it frees, and deletes it on
 *  a yes. */
export function useClearWatched(): (found: DownloadEntry[]) => void {
  const t = useT();
  const fmt = useFormat();
  const { remove } = useDownloads();
  return useCallback(
    (found: DownloadEntry[]) =>
      Alert.alert(
        t('offline.clearWatchedAsk', { count: found.length }),
        t('offline.clearWatchedFrees', { size: fmt.bytes(entriesBytes(found)) }),
        [
          { text: t('common.cancel'), style: 'cancel' },
          {
            text: t('common.delete'),
            style: 'destructive',
            onPress: () => {
              void removeEach(found, remove);
            },
          },
        ],
      ),
    [t, fmt, remove],
  );
}

/** Offers `found` once on a screen opened with `clear=watched`, which is how
 *  Siri and Shortcuts ask for it. */
export function useClearOnArrival(
  found: DownloadEntry[],
  clear: (found: DownloadEntry[]) => void,
): void {
  const router = useRouter();
  const ask = clearOnArrival(useLocalSearchParams<{ clear?: string }>().clear, found);
  useEffect(() => {
    if (ask) {
      router.setParams({ clear: undefined });
      clear(ask);
    }
  }, [ask, clear, router]);
}
