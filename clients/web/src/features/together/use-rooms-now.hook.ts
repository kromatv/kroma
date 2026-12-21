import type { Room } from '@kromatv/client/together';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { watchEvents } from '#web/shared/lib/events/watch-events';
import { useKromaClient } from '#web/shared/lib/providers/web-runtime';

const ROOM_TRIGGERS: ReadonlySet<string> = new Set(['together.room', 'notification.created']);
const ROOM_WINDOW_MS = 600;
const REREAD_MS = 30_000;
const NO_ROOMS: readonly Room[] = [];

/** The rooms the viewer is in or invited to, read again when an invitation
 *  arrives or a room they hear of changes or ends, every 30 seconds, each time
 *  the row is drawn again and when the page comes back into view. None while
 *  they load or cannot be read. */
export function useRoomsNow(): readonly Room[] {
  const client = useKromaClient();
  const queryClient = useQueryClient();
  useEffect(
    () =>
      watchEvents({
        client,
        wants: ({ type }) => ROOM_TRIGGERS.has(type),
        refresh: () => {
          void queryClient.invalidateQueries({ queryKey: client.query.together.rooms().queryKey });
        },
        windowMs: ROOM_WINDOW_MS,
      }),
    [client, queryClient],
  );
  const { data = NO_ROOMS } = useQuery({
    ...client.query.together.rooms(),
    refetchInterval: REREAD_MS,
    refetchOnMount: 'always',
    refetchOnWindowFocus: 'always',
  });
  return data;
}
