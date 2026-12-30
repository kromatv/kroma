import type { SmallDownload } from '@kromatv/client/media';

const MINUTE = 60;

const over = (bytes: number | null | undefined, speed: number | null) =>
  bytes && speed ? bytes / speed : 0;

/** Seconds until the smaller version is on the phone, over a line that moves
 * `speed` bytes a second: one made while it is sent takes the longer of the two.
 * One made beforehand counts its making alone. Null before the server measured
 * itself. */
export function smallerSeconds(offer: SmallDownload, speed: number | null): number | null {
  if (!offer.minutes) {
    return null;
  }
  const made = offer.minutes * MINUTE;
  return offer.now ? Math.max(made, over(offer.bytes, speed)) : made;
}

/** Seconds until `bytes` are on the phone, or null when either is not known. */
export function originalSeconds(bytes: number | null, speed: number | null): number | null {
  return over(bytes, speed) || null;
}
