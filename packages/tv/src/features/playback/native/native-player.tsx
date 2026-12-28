// A static import: Metro does not split a bundle, and `import()` throws when the dev server has
// dropped.

import { createTvEngine, masterUrl, planEngine } from '#tv/features/playback/native/backend';
import { NativeTrailer } from '#tv/features/playback/native/native-trailer.component';
import { PlayerSurface } from '#tv/features/playback/native/player-surface.component';
import { nativePictureInPicture } from '#tv/features/playback/native/pip';
import {
  type PlaybackBackend,
  PlaybackBackendProvider,
  type PlaybackPlatform,
  type RoomCallParts,
} from '#tv/features/playback/player/playback-backend';
import { TitleAhead } from '#tv/features/playback/player/title-ahead.component';
import { TvPlayer } from '#tv/features/playback/tv-player.component';

/** Playback on the native shells: expo-video or VLC for a film, expo-video for a
 * trailer, both loaded eagerly. `call` is the shell's part in a room's call,
 * where it can play voices. */
export function nativePlayback(call?: RoomCallParts): PlaybackPlatform {
  const backend: PlaybackBackend = {
    planEngine,
    createTvEngine,
    masterUrl,
    Surface: PlayerSurface,
    pictureInPicture: nativePictureInPicture,
    call,
  };
  return {
    Player: () => (
      <PlaybackBackendProvider value={backend}>
        <TvPlayer />
      </PlaybackBackendProvider>
    ),
    Trailer: NativeTrailer,
    Ahead: ({ item }) => (
      <PlaybackBackendProvider value={backend}>
        <TitleAhead item={item} />
      </PlaybackBackendProvider>
    ),
  };
}
