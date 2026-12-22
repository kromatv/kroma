import { useRef } from 'react';
import type { RoomSession } from '../../together';
import { useLiveRoom } from './live-room.hook';

/** What a room takes over in a player's transport, in seconds. */
export interface RoomTransport {
  playing: boolean;
  dur: number;
  togglePlay: () => void;
  seekTo: (sec: number) => void;
  skip: (delta: number) => void;
}

/** What a room takes over in a player's controls: its transport, its drag
 *  along the bar and its speed. */
export interface RoomControls extends RoomTransport {
  rate: number;
  rateSupported?: boolean;
  setRate: (rate: number) => void;
  scrubPreview: (sec: number | null) => void;
  scrubCommit: () => void;
}

function withinTitle(sec: number, durSec: number): number {
  return Math.max(0, durSec > 0 ? Math.min(durSec - 1, sec) : sec) * 1000;
}

/** `transport` with the person's play, pause, seek and skip asked of the room
 * `session` instead, so everyone sees the same thing: a seek stays a second
 * short of the end, and a skip counts from `positionSec`, where this player is. */
export function roomTransport<T extends RoomTransport>(
  transport: T,
  session: RoomSession,
  positionSec: () => number,
): T {
  const seek = (sec: number) => session.seek(withinTitle(sec, transport.dur));
  return {
    ...transport,
    togglePlay: () => {
      if (transport.playing) {
        session.pause();
      } else {
        session.play();
      }
    },
    seekTo: seek,
    skip: (delta: number) => seek(positionSec() + delta),
  };
}

function roomControls<T extends RoomControls>(
  controller: T,
  session: RoomSession,
  positionSec: () => number,
): T {
  return {
    ...roomTransport(controller, session, positionSec),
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
export function useRoomController<T extends RoomControls>(
  controller: T,
  session: RoomSession | null,
  positionSec: () => number,
): T {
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
