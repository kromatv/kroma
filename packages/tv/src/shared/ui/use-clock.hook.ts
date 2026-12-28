import { endsAtClock, useLocale } from '@kromatv/ui';
import { formatClock } from '@kromatv/ui/intl';
import { useSyncExternalStore } from 'react';

const TICK_MS = 30_000;

function everyTick(onTick: () => void) {
  const id = setInterval(onTick, TICK_MS);
  return () => clearInterval(id);
}

/** Live wall clock ("20:15"): 24-hour, updated each minute, and at once when a
 *  screen kept behind another one shows again. */
export function useClock(): string {
  return useSyncExternalStore(everyTick, () => formatClock(new Date()));
}

/** The time a playback of `remainingMs` started now would end, kept as current
 *  as [`useClock`]. Empty when the length is unknown. */
export function useEndsAt(remainingMs: number): string {
  const locale = useLocale();
  return useSyncExternalStore(everyTick, () => endsAtClock(remainingMs, locale));
}
