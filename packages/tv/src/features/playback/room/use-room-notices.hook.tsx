import { type RoomBannerShown, useRoomBanner } from '@kromatv/core/react';
import { useT } from '@kromatv/ui';
import { formatTimecodeMs } from '@kromatv/ui/intl';
import { toast } from '@kromatv/ui/kit';
import { useEffect, useEffectEvent } from 'react';
import { usePlayerRoom } from '#tv/features/playback/room/player-room';
import { useAuth } from '#tv/shared/providers/auth';
import { WatcherFace } from '#tv/shared/together/watcher-face.component';

const FACE_SIZE = 40;

/** Says in a notice, with their face, what someone else in the player's room
 *  just did: play, pause, a jump, a title, coming, going, or keeping everyone
 *  waiting. Nothing outside a room. */
export function useRoomNotices(): void {
  const t = useT();
  const viewer = useAuth().user?.id ?? null;
  const shown = useRoomBanner(usePlayerRoom()?.session ?? null, viewer);
  const say = useEffectEvent(({ said, by, positionMs }: RoomBannerShown) =>
    toast({
      message: t(said, { name: by.name, time: formatTimecodeMs(positionMs) }),
      icon: <WatcherFace watcher={by} size={FACE_SIZE} />,
    }),
  );
  useEffect(() => {
    if (shown) {
      say(shown);
    }
  }, [shown]);
}
