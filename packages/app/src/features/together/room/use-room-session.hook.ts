import type { UserId } from '@kromatv/client/accounts';
import type { Room } from '@kromatv/client/together';
import { RoomSession, type TogetherPlayer } from '@kromatv/core';
import { useEffect, useRef, useState } from 'react';
import { leaveSoon, stayIn } from '#app/features/together/room/room-departure';
import { roomEvents } from '#app/features/together/room/room-events';
import { useLiveRoom } from '#app/features/together/room/use-live-room.hook';
import { useSignedInClient } from '#app/shared/platform/app-platform';

/** Whether the player can play where it stands, and whether it ran out of data. */
export interface RoomReadiness {
  playable: boolean;
  stalled: boolean;
}

/** A player opening in `room` for `viewer`, through `player`: how ready it is,
 *  and `away` while nobody can see it play. `player` stays the same for as long
 *  as the player is mounted. */
export interface RoomOpening {
  room: Room | null;
  viewer: UserId | null;
  player: TogetherPlayer;
  readiness: RoomReadiness;
  away: boolean;
}

function useReports(session: RoomSession | null, { playable, stalled }: RoomReadiness): void {
  useEffect(() => {
    if (stalled) {
      session?.stalled();
    } else if (playable) {
      session?.ready();
    }
  }, [session, stalled, playable]);
}

function useAway(session: RoomSession | null, { away }: Pick<RoomOpening, 'away'>): void {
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

/** `session` for as long as the person is in its room: null without one, once
 *  the room is over, and once the person left it. */
export function useLiveSession(session: RoomSession | null): RoomSession | null {
  return useLiveRoom(session) ? session : null;
}

/** Runs the {@link RoomSession} of `room` over `player` for as long as the
 * player is mounted, and leaves the room two seconds after it closes unless a
 * player opens in that room again. It tells the room when the player can play,
 * when it stalls, and when it goes away and comes back, until the room is over
 * or the person left it. Null without a room. */
export function useRoomSession(opening: RoomOpening): RoomSession | null {
  const { room, viewer, player, readiness, away } = opening;
  const client = useSignedInClient();
  const [session] = useState(
    () => room && new RoomSession({ client, room, viewer, player, listen: roomEvents(client) }),
  );
  useRunning(session);
  const live = useLiveSession(session);
  useReports(live, readiness);
  useAway(live, { away });
  return session;
}
