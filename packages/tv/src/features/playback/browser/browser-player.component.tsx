import { browserCallMedia, FacePicture } from '@kromatv/room-call/browser';
import type { ReactNode } from 'react';
import { createTvEngine, planEngine } from '#tv/features/playback/browser/backend';
import { PlayerSurface } from '#tv/features/playback/browser/player-surface.component';
import { browserPictureInPicture } from '#tv/features/playback/browser/surface-pip';
import {
  type PlaybackBackend,
  PlaybackBackendProvider,
} from '#tv/features/playback/player/playback-backend';
import { TvPlayer } from '#tv/features/playback/tv-player.component';

const media = browserCallMedia();

const BROWSER_BACKEND: PlaybackBackend = {
  planEngine,
  createTvEngine,
  Surface: PlayerSurface,
  pictureInPicture: browserPictureInPicture,
  call: media && { media, Face: FacePicture },
};

/** The player screen on the browser shells: a `<video>`, AVPlay or mpv, and
 * the others' voices and faces where the browser can take them. */
export function BrowserPlayer(): ReactNode {
  return (
    <PlaybackBackendProvider value={BROWSER_BACKEND}>
      <TvPlayer />
    </PlaybackBackendProvider>
  );
}
