import type { RoomMessage } from '@kromatv/core';
import { type RoomBannerShown, useRoomBanner, useRoomMessage } from '@kromatv/core/react';
import { useT } from '@kromatv/ui';
import { formatTimecodeMs } from '@kromatv/ui/intl';
import { toast } from '@kromatv/ui/kit';
import { useEffect, useEffectEvent } from 'react';
import { usePlayerRoom } from '#tv/features/playback/room/player-room';
import { useAuth } from '#tv/shared/providers/auth';
import { WatcherFace } from '#tv/shared/together/watcher-face.component';

const FACE_SIZE = 52;
const MESSAGE_MS = 6000;
const MESSAGE_LINES = 3;
const POSITION = 'top-center';

function useWhatTheyDid(): void {
  const t = useT();
  const viewer = useAuth().user?.id ?? null;
  const shown = useRoomBanner(usePlayerRoom()?.session ?? null, viewer);
  const say = useEffectEvent(({ said, by, positionMs }: RoomBannerShown) =>
    toast({
      message: t(said, { name: by.name, time: formatTimecodeMs(positionMs) }),
      icon: <WatcherFace watcher={by} size={FACE_SIZE} />,
      position: POSITION,
    }),
  );
  useEffect(() => {
    if (shown) {
      say(shown);
    }
  }, [shown]);
}

function showMessage({ by, text }: RoomMessage): void {
  toast({
    message: by.name,
    detail: text,
    detailLines: MESSAGE_LINES,
    icon: <WatcherFace watcher={by} size={FACE_SIZE} />,
    position: POSITION,
    duration: MESSAGE_MS,
  });
}

function useWhatTheyWrote(): void {
  const { user } = useAuth();
  const message = useRoomMessage(usePlayerRoom()?.session ?? null, user?.id ?? null);
  const heard = user?.kids ? null : message;
  useEffect(() => {
    if (heard) {
      showMessage(heard);
    }
  }, [heard]);
}

/** Says in a notice, with their face, what someone else in the player's room
 *  just did: play, pause, a jump, a title, coming, going, or keeping everyone
 *  waiting. What they write shows the same way for a little longer, but not to
 *  a Kids profile (PLAY-134, PLAY-135). Nothing outside a room. */
export function useRoomNotices(): void {
  useWhatTheyDid();
  useWhatTheyWrote();
}
