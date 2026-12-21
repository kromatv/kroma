import type { RoomSession } from '@kromatv/core';
import type { PlayerController } from '@kromatv/ui';
import { useRef } from 'react';
import { useLiveRoom } from '#app/features/together/room/use-live-room.hook';

function withinTitle(sec: number, durSec: number): number {
  return Math.max(0, durSec > 0 ? Math.min(durSec - 1, sec) : sec) * 1000;
}

function roomControls(
  controller: PlayerController,
  session: RoomSession,
  positionSec: () => number,
): PlayerController {
  const seek = (sec: number) => session.seek(withinTitle(sec, controller.dur));
  return {
    ...controller,
    togglePlay: () => {
      if (controller.playing) {
        session.pause();
      } else {
        session.play();
      }
    },
    seekTo: seek,
    skip: (delta) => seek(positionSec() + delta),
    rate: 1,
    rateSupported: false,
    setRate: () => undefined,
  };
}

/** `controller` with the person's play, pause, seek, skip and the drop of a
 * drag asked of the room, so everyone sees the same thing; a drag still
 * previews on this screen alone, and the speed stays normal with its row
 * hidden. `controller` itself without a session, once the room is over, and
 * once the person left it. */
export function useRoomController(
  controller: PlayerController,
  session: RoomSession | null,
  positionSec: () => number,
): PlayerController {
  const dragged = useRef<number | null>(null);
  const live = useLiveRoom(session);
  if (!session || !live) {
    return controller;
  }
  const controls = roomControls(controller, session, positionSec);
  return {
    ...controls,
    scrubPreview: (abs) => {
      dragged.current = abs;
      controller.scrubPreview(abs);
    },
    scrubCommit: () => {
      const dropped = dragged.current;
      dragged.current = null;
      controller.scrubPreview(null);
      if (dropped !== null) {
        controls.seekTo(dropped);
      }
    },
  };
}
