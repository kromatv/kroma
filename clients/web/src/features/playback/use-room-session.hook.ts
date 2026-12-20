import type { Room } from '@kromatv/client/together';
import { RoomSession, roomPositionMs } from '@kromatv/core';
import { useEffect, useRef, useState } from 'react';
import { leaveSoon, stayIn } from '#web/features/playback/room-departure';
import { roomEvents } from '#web/features/playback/room-events';
import { useLiveRoom } from '#web/features/playback/use-live-room.hook';
import type { HeldStart, VideoPlayback } from '#web/features/playback/video-engine';
import { WebRoomPlayer } from '#web/features/playback/web-room-player';
import { useTabShown } from '#web/shared/lib/device/use-tab-shown.hook';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

type Engine = Pick<
  VideoPlayback,
  'videoRef' | 'getPosition' | 'play' | 'pause' | 'seekTo' | 'ready' | 'waiting' | 'waitReason'
>;

/** A player opening in `room`, `pb` its engine and `pip` whether it shows in
 * picture in picture, which keeps a hidden tab watching. */
export interface RoomPlayer {
  room: Room | null;
  pb: Engine;
  pip: boolean;
}

/** Where a player opening in `room` starts: where the room is now, by this
 * device's clock. Nothing without a room. */
export function heldStartIn(room: Room | null): HeldStart | undefined {
  return room ? { atSec: roomPositionMs(room, Date.now()) / 1000 } : undefined;
}

function useReports(session: RoomSession | null, { ready, waiting, waitReason }: Engine): void {
  const stalled = waitReason === 'buffering';
  const playable = ready && !waiting;
  useEffect(() => {
    if (stalled) {
      session?.stalled();
    } else if (playable) {
      session?.ready();
    }
  }, [session, stalled, playable]);
}

function useAway(session: RoomSession | null, { pip }: Pick<RoomPlayer, 'pip'>): void {
  const away = !useTabShown() && !pip;
  const reported = useRef(false);
  useEffect(() => {
    if (!session || away === reported.current) {
      return;
    }
    reported.current = away;
    if (away) {
      session.background();
    } else {
      session.foreground();
    }
  }, [session, away]);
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

function useRunning(session: RoomSession | null): void {
  useEffect(() => {
    if (!session) {
      return undefined;
    }
    stayIn(session);
    session.start();
    return () => leaveSoon(session);
  }, [session]);
}

function useLiveSession(session: RoomSession | null): RoomSession | null {
  return useLiveRoom(session) ? session : null;
}

/** Runs the {@link RoomSession} of `room` over the web player for as long as the
 * player is mounted, and leaves the room two seconds after it closes unless a
 * player opens in that room again. It tells the room when the player can play,
 * when it stalls, and when the tab goes to the background outside picture in
 * picture, and asks the room to play or pause when the person does it without
 * the player's controls, until the room is over or the person left it. Null
 * without a room. */
export function useRoomSession({ room, pb, pip }: RoomPlayer): RoomSession | null {
  const webRuntime = useWebRuntime();
  const [player] = useState(() => new WebRoomPlayer());
  useEffect(() => {
    const { videoRef, getPosition, play, pause, seekTo } = pb;
    player.drive({ video: () => videoRef.current, getPosition, play, pause, seekTo });
  });
  const [session] = useState(
    () =>
      room &&
      new RoomSession({
        client: webRuntime.client,
        room,
        player,
        listen: roomEvents(webRuntime.client),
      }),
  );
  useRunning(session);
  const live = useLiveSession(session);
  useReports(live, pb);
  useAway(live, { pip });
  useOutsideToggles(live, player);
  return session;
}
