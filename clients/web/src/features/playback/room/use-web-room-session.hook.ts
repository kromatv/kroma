import { useRoomSession } from '@kromatv/app';
import { type RoomReadiness, useLiveSession } from '@kromatv/core/react';
import type { UserId } from '@kromatv/client/accounts';
import type { Room } from '@kromatv/client/together';
import { type RoomSession, roomPositionMs } from '@kromatv/core';
import { useEffect, useState } from 'react';
import type { HeldStart, VideoPlayback } from '#web/features/playback/engine/video-engine';
import { WebRoomPlayer } from '#web/features/playback/room/web-room-player';
import { useTabShown } from '#web/shared/lib/device/use-tab-shown.hook';

type Engine = Pick<
  VideoPlayback,
  | 'videoRef'
  | 'getPosition'
  | 'dur'
  | 'play'
  | 'pause'
  | 'seekTo'
  | 'ready'
  | 'waiting'
  | 'waitReason'
>;

/** A player opening in `room` for `viewer`, `pb` its engine and `pip` whether
 * it shows in picture in picture, which keeps a hidden tab watching. */
export interface RoomPlayer {
  room: Room | null;
  viewer: UserId | null;
  pb: Engine;
  pip: boolean;
}

/** Where a player opening in `room` starts: where the room is now, by this
 * device's clock. Nothing without a room. */
export function heldStartIn(room: Room | null): HeldStart | undefined {
  return room ? { atSec: roomPositionMs(room, Date.now()) / 1000 } : undefined;
}

function readinessOf({ ready, waiting, waitReason }: Engine): RoomReadiness {
  return { playable: ready && !waiting, stalled: waitReason === 'buffering' };
}

function useOutsideToggles(session: RoomSession | null, player: WebRoomPlayer): void {
  useEffect(() => {
    if (!session) {
      return undefined;
    }
    const heard = (event: Event) => {
      const now = player.outside(event);
      if (now === 'pause') {
        session.pause();
      } else if (now === 'play') {
        session.play();
      }
    };
    const stop = new AbortController();
    for (const type of ['play', 'pause']) {
      document.addEventListener(type, heard, { capture: true, signal: stop.signal });
    }
    return () => stop.abort();
  }, [session, player]);
}

/** Runs the {@link RoomSession} of `room` over the web player, as
 * `useRoomSession` does over any player: the room hears this one is away while
 * the tab is hidden outside picture in picture, and is asked to play or pause
 * when the person does it without the player's controls, until the room is over
 * or the person left it. Null without a room. */
export function useWebRoomSession({ room, viewer, pb, pip }: RoomPlayer): RoomSession | null {
  const [player] = useState(() => new WebRoomPlayer());
  useEffect(() => {
    const { videoRef, getPosition, dur, play, pause, seekTo } = pb;
    player.drive({ video: () => videoRef.current, getPosition, dur, play, pause, seekTo });
  });
  const away = !useTabShown() && !pip;
  const session = useRoomSession({ room, viewer, player, readiness: readinessOf(pb), away });
  useOutsideToggles(useLiveSession(session), player);
  return session;
}
