import type { UserId } from '@kromatv/client/accounts';
import type { Room } from '@kromatv/client/together';
import { useEffect, useRef, useState } from 'react';
import {
  RoomSession,
  type RoomSessionClient,
  type RoomSessionOptions,
  type TogetherPlayer,
} from '../../together';
import { useLiveSession } from './live-room.hook';
import { leaveSoon, stayIn } from './room-departure';
import { type EventsClient, roomEvents } from './room-events';

/** Whether the player can play where it stands, and whether it ran out of data. */
export interface RoomReadiness {
  playable: boolean;
  stalled: boolean;
}

/** A player opening in `room` for `viewer`, through `player`, on the server
 *  `client` is signed in to: how ready it is, and `away` while nobody can see
 *  it play. The room is heard through `listen`, an event socket the app already
 *  holds, or without it on one of its own. `client`, `player` and `listen` stay
 *  the same for as long as the player is mounted. */
export interface RoomOpening {
  client: RoomSessionClient & EventsClient;
  room: Room | null;
  viewer: UserId | null;
  player: TogetherPlayer;
  listen?: RoomSessionOptions['listen'];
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

/** Runs the {@link RoomSession} of `room` over `player` for as long as the
 * player is mounted, and leaves the room two seconds after it closes unless a
 * player opens in that room again. It tells the room when the player can play,
 * when it stalls, and when it goes away and comes back, until the room is over
 * or the person left it. Null without a room. */
export function useRoomSession(opening: RoomOpening): RoomSession | null {
  const { client, room, viewer, player, readiness, away } = opening;
  const [session] = useState(() => {
    const listen = opening.listen ?? roomEvents(client);
    return room && new RoomSession({ client, room, viewer, player, listen });
  });
  useRunning(session);
  const live = useLiveSession(session);
  useReports(live, readiness);
  useAway(live, { away });
  return session;
}
