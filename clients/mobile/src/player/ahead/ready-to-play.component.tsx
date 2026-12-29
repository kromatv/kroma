import type { ItemId, MediaItem } from '@kromatv/client/media';
import { useQuery } from '@tanstack/react-query';
import { useIsFocused } from 'expo-router';
import { useDownloads } from '#mobile/lib/downloads';
import { usePlay } from '#mobile/lib/play.hook';
import { useClient } from '#mobile/lib/session';
import { useGetReady } from './get-ready.hook';

const SETTLED_MS = 300;

function BeginningAhead({ item }: Readonly<{ item: MediaItem }>) {
  const { playback } = useClient().query;
  const { data, isFetching } = useQuery({ ...playback.itemProgress(item.id), staleTime: 15_000 });
  useGetReady(item, { leftAt: isFetching ? undefined : data, afterMs: SETTLED_MS });
  return null;
}

/** Has the server write the first seconds of the title `id` while the page that
 * offers it is read, so that Play finds them there. Asks nothing for a download,
 * for a television, or while another screen covers the page. Draws nothing. */
export function ReadyToPlay({ id }: Readonly<{ id: ItemId }>) {
  const { media } = useClient().query;
  const { data: item } = useQuery({ ...media.item(id), staleTime: Infinity });
  const isOnScreen = useIsFocused();
  const { device } = usePlay();
  const { status } = useDownloads().stateFor(id);
  const isWanted = isOnScreen && !device && status !== 'done';
  return isWanted && item ? <BeginningAhead key={id} item={item} /> : null;
}
