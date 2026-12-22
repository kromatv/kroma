// Loaded with everything else. Metro does not code-split a production bundle, so
// `import()` buys nothing there. In development it's worse: a dynamic import is
// a lazy bundle fetch from the dev server, and throws outright when the HMR
// client isn't connected ("Render Error: Expected HMRClient.setup() call at
// startup"), which raised a red box on Apple TV instead of the player every
// time the Metro server had dropped. See TvQuickConnect for the same trap.

import { createTvEngine, planEngine } from '#tv/features/playback/native/backend';
import { NativeTrailer } from '#tv/features/playback/native/native-trailer.component';
import { PlayerSurface } from '#tv/features/playback/native/player-surface.component';
import { nativePictureInPicture } from '#tv/features/playback/native/pip';
import {
  type PlaybackBackend,
  PlaybackBackendProvider,
  type PlaybackPlatform,
  type RoomCallParts,
} from '#tv/features/playback/player/playback-backend';
import { TvPlayer } from '#tv/features/playback/tv-player.component';

/** Playback on the native shells: expo-video or VLC for a film, expo-video for a
 * trailer, both loaded eagerly. `call` is the shell's part in a room's call,
 * where it can play voices. */
export function nativePlayback(call?: RoomCallParts): PlaybackPlatform {
  const backend: PlaybackBackend = {
    planEngine,
    createTvEngine,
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
  };
}
