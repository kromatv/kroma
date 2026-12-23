import type { PlayerController } from '@kromatv/ui';

/** Does nothing, and is the same function on every render, so that a control
 * given it is not drawn again at each playback tick. */
export const doNothing = (): undefined => undefined;

/** What the set itself holds, and the player's chrome hides: the volume, the
 * whole screen, and a picture with one quality. */
export const TELEVISION_CONTROLS = {
  volume: 1,
  muted: false,
  setVolume: doNothing,
  toggleMute: doNothing,
  qualityId: 'auto',
  setQuality: doNothing,
  fullscreen: false,
  toggleFullscreen: doNothing,
} satisfies Partial<PlayerController>;
