// One level, one fade and one mute key for both halves, so a television and a browser play a theme
// alike.

import { deviceStorage, type SessionStorage } from '@kromatv/client';

const MUTE_KEY = 'kroma.theme.muted';

export const TARGET_VOLUME = 0.35;
export const FADE_IN_MS = 900;
export const FADE_OUT_MS = 600;

/** The stored mute preference. Safe everywhere: a device with no store reads
 * as unmuted, which is the design's default. */
export function readThemeMuted(storage?: SessionStorage | null): boolean {
  try {
    return deviceStorage(storage)?.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

export function writeThemeMuted(muted: boolean, storage?: SessionStorage | null): void {
  try {
    deviceStorage(storage)?.setItem(MUTE_KEY, muted ? '1' : '0');
  } catch {
    // A device that cannot save still honours the choice for this session.
  }
}
