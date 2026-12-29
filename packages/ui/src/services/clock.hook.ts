import { useSyncExternalStore } from 'react';
import { endsAtClock } from '#ui/components/organisms/player/lib/fmt';
import { formatClock } from '#ui/lib/language/intl';
import { useLocale } from './i18n';

const TICK_MS = 30_000;

function everyTick(onTick: () => void) {
  const id = setInterval(onTick, TICK_MS);
  return () => clearInterval(id);
}

const noClock = () => '';

/** Live wall clock ("20:15"): 24-hour, updated each minute, and at once when a
 *  screen kept behind another one shows again. */
export function useClock(): string {
  return useSyncExternalStore(everyTick, () => formatClock(new Date()), noClock);
}

/** The time a playback of `remainingMs` started now would end, kept as current
 *  as [`useClock`]. Empty when the length is unknown. */
export function useEndsAt(remainingMs: number): string {
  const locale = useLocale();
  return useSyncExternalStore(everyTick, () => endsAtClock(remainingMs, locale), noClock);
}
