import { useSyncExternalStore } from 'react';
import { endsAtClock } from '#ui/components/organisms/player/lib/fmt';
import { formatTime } from '#ui/lib/language/intl';
import { useTimeReader } from './time-format';

const TICK_MS = 30_000;

function everyTick(onTick: () => void) {
  const id = setInterval(onTick, TICK_MS);
  return () => clearInterval(id);
}

const noClock = () => '';

/** Live wall clock (`20:15`, `8:15 PM`): on the clock the account reads, updated
 *  each minute, and at once when a screen kept behind another one shows again. */
export function useClock(): string {
  const reader = useTimeReader();
  return useSyncExternalStore(everyTick, () => formatTime(reader, Date.now()) ?? '', noClock);
}

/** The time a playback of `remainingMs` started now would end, kept as current
 *  as [`useClock`]. Empty when the length is unknown. */
export function useEndsAt(remainingMs: number): string {
  const { locale, timeFormat } = useTimeReader();
  return useSyncExternalStore(
    everyTick,
    () => endsAtClock(remainingMs, locale, timeFormat),
    noClock,
  );
}
