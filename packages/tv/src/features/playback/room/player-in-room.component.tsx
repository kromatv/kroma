import type { Room } from '@kromatv/client/together';
import { type RoomSession, roomPositionMs } from '@kromatv/core';
import {
  type HeardCall,
  RoomCallContext,
  useFilmDuck,
  useLiveSession,
  useOutsideToggles,
  useRoomCall,
  useRoomSession,
} from '@kromatv/core/react';
import { useForeground } from '@kromatv/ui';
import { type ReactNode, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import {
  PlaybackBackendProvider,
  usePlaybackBackend,
} from '#tv/features/playback/player/playback-backend';
import { backendInRoom } from '#tv/features/playback/room/backend-in-room';
import { type PlayerRoom, PlayerRoomContext } from '#tv/features/playback/room/player-room';
import { TvRoomPlayer } from '#tv/features/playback/room/tv-room-player';
import { useClient } from '#tv/shared/navigation/router';
import { useAuth } from '#tv/shared/providers/auth';
import { useConnection } from '#tv/shared/providers/connection';

function useRoomPlayer(room: Room): { player: TvRoomPlayer; seat: PlayerRoom } {
  const client = useClient();
  const { listen } = useConnection().events;
  const viewer = useAuth().user?.id ?? null;
  const [startSec] = useState(() => roomPositionMs(room, Date.now()) / 1000);
  const [player] = useState(() => new TvRoomPlayer(startSec));
  const [elsewhere, setElsewhere] = useState(false);
  const readiness = useSyncExternalStore(player.subscribe, player.readiness);
  const away = !useForeground() && !elsewhere;
  const session = useRoomSession({ client, room, viewer, player, listen, readiness, away });
  useOutsideToggles(useLiveSession(session), { player, away });
  useEffect(() => () => player.close(), [player]);
  return {
    player,
    seat: useMemo(() => ({ session, startSec, see: setElsewhere }), [session, startSec]),
  };
}

function useCallInRoom(session: RoomSession | null, player: TvRoomPlayer): HeardCall | null {
  const client = useClient();
  const viewer = useAuth().user?.id ?? null;
  const media = usePlaybackBackend().call?.media ?? null;
  const call = useRoomCall({ client, session, viewer, media });
  useFilmDuck(call, viewer, player.duck);
  return call;
}

/** The player drawn in `children` plays in `room` for as long as it is mounted:
 *  the title opens where the others are, and its engine follows them. The
 *  others' voices play beside it, the film lower while one of them talks. */
export function PlayerInRoom({ room, children }: Readonly<{ room: Room; children: ReactNode }>) {
  const backend = usePlaybackBackend();
  const { player, seat } = useRoomPlayer(room);
  const call = useCallInRoom(seat.session, player);
  const inRoom = useMemo(() => backendInRoom(backend, player), [backend, player]);
  return (
    <PlaybackBackendProvider value={inRoom}>
      <PlayerRoomContext value={seat}>
        <RoomCallContext value={call}>{children}</RoomCallContext>
      </PlayerRoomContext>
    </PlaybackBackendProvider>
  );
}
