import type { PageBarItem } from '@kromatv/ui/kit';
import {
  useClearOnArrival,
  useClearWatched,
  useWatchedDownloads,
} from '#mobile/lib/downloads/use-clear-watched.hook';
import { useT } from '#mobile/lib/i18n';

/** The downloads page's action that deletes every download already watched,
 *  null while there is none. */
export function useClearWatchedAction(): PageBarItem | null {
  const t = useT();
  const found = useWatchedDownloads();
  const clear = useClearWatched();
  useClearOnArrival(found, clear);
  if (found.length === 0) {
    return null;
  }
  return {
    icon: 'trash',
    label: t('offline.clearWatched'),
    onPress: () => clear(found),
  };
}
