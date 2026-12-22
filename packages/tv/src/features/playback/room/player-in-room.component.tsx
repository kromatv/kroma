import type { Room } from '@kromatv/client/together';
import { roomPositionMs } from '@kromatv/core';
import { useLiveSession, useOutsideToggles, useRoomSession } from '@kromatv/core/react';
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

/** The player drawn in `children` plays in `room` for as long as it is mounted:
 *  the title opens where the others are, and its engine follows them. */
export function PlayerInRoom({ room, children }: Readonly<{ room: Room; children: ReactNode }>) {
  const backend = usePlaybackBackend();
  const { player, seat } = useRoomPlayer(room);
  const inRoom = useMemo(() => backendInRoom(backend, player), [backend, player]);
  return (
    <PlaybackBackendProvider value={inRoom}>
      <PlayerRoomContext value={seat}>{children}</PlayerRoomContext>
    </PlaybackBackendProvider>
  );
}
