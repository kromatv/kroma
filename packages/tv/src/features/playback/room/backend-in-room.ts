import type { PlaybackBackend } from '#tv/features/playback/player/playback-backend';
import type { TvRoomPlayer } from '#tv/features/playback/room/tv-room-player';

/** `backend`, each engine it builds handed to the room through `player`. */
export function backendInRoom(backend: PlaybackBackend, player: TvRoomPlayer): PlaybackBackend {
  return {
    ...backend,
    createTvEngine: (args) =>
      player.open(args, (listeners) => backend.createTvEngine({ ...args, listeners })),
  };
}
