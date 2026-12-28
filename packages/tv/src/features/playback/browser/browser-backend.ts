import { browserCallMedia, FacePicture } from '@kromatv/room-call/browser';
import { createTvEngine, masterUrl, planEngine } from '#tv/features/playback/browser/backend';
import { PlayerSurface } from '#tv/features/playback/browser/player-surface.component';
import { browserPictureInPicture } from '#tv/features/playback/browser/surface-pip';
import type { PlaybackBackend } from '#tv/features/playback/player/playback-backend';

const media = browserCallMedia();

/** Playback on the browser shells: a `<video>`, AVPlay or mpv, and the others'
 * voices and faces where the browser can take them. */
export const BROWSER_BACKEND: PlaybackBackend = {
  planEngine,
  createTvEngine,
  masterUrl,
  Surface: PlayerSurface,
  pictureInPicture: browserPictureInPicture,
  call: media && { media, Face: FacePicture },
};
