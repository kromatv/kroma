import { useRoomCall, useRoomSession } from '@kromatv/app';
import { useFilmDuck, useLiveSession } from '@kromatv/core/react';
import type { UserId } from '@kromatv/client/accounts';
import type { Room } from '@kromatv/client/together';
import type { RoomSession } from '@kromatv/core';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { EngineRoomPlayer } from '#mobile/player/room/engine-room-player';
import type { PlayerRoom } from '#mobile/player/room/player-room';
import { useCameraInSight } from '#mobile/player/room/use-camera-in-sight.hook';

const heedApp = (changed: () => void) => {
  const subscription = AppState.addEventListener('change', changed);
  return () => subscription.remove();
};

const OUT_OF_SIGHT: ReadonlySet<AppStateStatus> = new Set(['background', 'inactive']);

const outOfSight = () => OUT_OF_SIGHT.has(AppState.currentState);

function useOutsideToggles({
  session,
  player,
  away,
}: Readonly<{ session: RoomSession | null; player: EngineRoomPlayer; away: boolean }>): void {
  useEffect(() => {
    if (!session || away) {
      return undefined;
    }
    return player.onToggle((now) => {
      if (now === 'pause') {
        session.pause();
      } else {
        session.play();
      }
    });
  }, [session, player, away]);
}

/** Runs the session of `room` for `viewer` over the phone's engine for as
 *  long as the caller is mounted, as `useRoomSession` does over any player:
 *  the room hears this person is away while the app is in the background or
 *  covered, by a phone call for one, with the picture on no other screen, and
 *  a play or pause they make outside the player's controls while in sight is
 *  asked of the room. The room's call runs beside it, the film plays lower
 *  while someone else in it talks, and the camera records only while the app
 *  is on screen. */
export function useRoomPlayer(room: Room, viewer: UserId | null): PlayerRoom {
  const [player] = useState(() => new EngineRoomPlayer());
  const [elsewhere, setElsewhere] = useState(false);
  const readiness = useSyncExternalStore(player.subscribe, player.readiness);
  const away = useSyncExternalStore(heedApp, outOfSight) && !elsewhere;
  const session = useRoomSession({ room, viewer, player, readiness, away });
  useOutsideToggles({ session: useLiveSession(session), player, away });
  const call = useRoomCall(session, viewer);
  useFilmDuck(call, viewer, player.duck);
  useCameraInSight(call);
  return useMemo(() => ({ player, session, call, see: setElsewhere }), [player, session, call]);
}
