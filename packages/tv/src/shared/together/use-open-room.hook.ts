import { apiErrorText } from '@kromatv/client';
import type { RoomId } from '@kromatv/client/together';
import { useT } from '@kromatv/ui';
import { toast } from '@kromatv/ui/kit';
import { useCallback } from 'react';
import { useNav } from '#tv/shared/navigation/router';
import { useAuth } from '#tv/shared/providers/auth';
import { useConnection } from '#tv/shared/providers/connection';
import { playingOnceIn } from '#tv/shared/together/playing-in';

/** Takes the television into a room: the player of the title it is on opens
 *  where the others are, over the screen it was called from or in place of the
 *  player already open. A room that is over, or cannot be read, says so. */
export function useOpenRoom(): (roomId: RoomId) => void {
  const t = useT();
  const { route, go, swap } = useNav();
  const { client } = useConnection();
  const viewer = useAuth().user?.id ?? null;
  const playingNow = route.name === 'player';
  return useCallback(
    (roomId: RoomId) => {
      if (!client) {
        return;
      }
      playingOnceIn(client, roomId, viewer).then(
        (playing) => {
          if (playing === null) {
            toast({ message: t('together.roomGone'), icon: 'users-group' });
          } else if (playingNow) {
            swap('player', playing);
          } else {
            go('player', playing);
          }
        },
        (error: unknown) =>
          toast({ message: apiErrorText(error, t('error.serverBody')), icon: 'alert-triangle' }),
      );
    },
    [client, viewer, playingNow, go, swap, t],
  );
}
