import { IconButton } from '@kromatv/ui/kit';
import {
  useClearOnArrival,
  useClearWatched,
  useWatchedDownloads,
} from '#mobile/lib/downloads/use-clear-watched.hook';
import { useT } from '#mobile/lib/i18n';

/** The downloads page's button that deletes every download already watched,
 *  shown while there is one. */
export function ClearWatchedAction() {
  const t = useT();
  const found = useWatchedDownloads();
  const clear = useClearWatched();
  useClearOnArrival(found, clear);
  if (found.length === 0) {
    return null;
  }
  return (
    <IconButton
      variant="ghost"
      diameter={40}
      glyph={22}
      hitSlop={10}
      icon="trash"
      label={t('offline.clearWatched')}
      onPress={() => clear(found)}
    />
  );
}
