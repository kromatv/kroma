const UPLINK = 2_400_000;
const BEST = 600_000;

/** The most a face may take of the connection to each of `listeners` devices,
 * in bits a second: a sharp picture for a few, and for many an even share of
 * what a home's upload spares beside a film. */
export function faceBitrate(listeners: number): number {
  return Math.min(BEST, Math.round(UPLINK / Math.max(1, listeners)));
}
