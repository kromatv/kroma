const DAY_MS = 86_400_000;

/** The days before `expiresAt`, in seconds, seen from `now`, in milliseconds. A
 * day begun counts whole, and a date gone by leaves none. */
export function daysLeft(expiresAt: number, now: number): number {
  return Math.max(0, Math.ceil((expiresAt * 1000 - now) / DAY_MS));
}
