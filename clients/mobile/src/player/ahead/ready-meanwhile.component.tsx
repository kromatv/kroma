import type { MediaItem } from '@kromatv/client/media';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useClient } from '#mobile/lib/session';
import { useGetReady } from './get-ready.hook';

/** A position this phone read of late is there sooner than this. */
const ASKED_MS = 30;

function useHeldPosition({ id }: MediaItem) {
  const { playback } = useClient().query;
  const queryClient = useQueryClient();
  const [held] = useState(() => {
    const resumed = queryClient.getQueryData(playback.continueWatching().queryKey);
    const listed = resumed?.find(({ item }) => item.id === id);
    const read = queryClient.getQueryData(playback.itemProgress(id).queryKey);
    return read ?? (listed && { ...listed, itemId: id });
  });
  return held;
}

/** Has the server write the first seconds of `item` from the position this phone holds, while the
 *  server is asked whether it is still the one. Draws nothing. */
export function ReadyMeanwhile({ item }: Readonly<{ item: MediaItem }>) {
  useGetReady(item, { leftAt: useHeldPosition(item), afterMs: ASKED_MS });
  return null;
}
