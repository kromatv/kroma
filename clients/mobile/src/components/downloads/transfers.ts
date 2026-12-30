import type { MediaItem } from '@kromatv/client/media';
import type { Translate } from '@kromatv/i18n';
import type { DownloadingMode } from '#mobile/lib/downloads';
import type { Arrival } from '#mobile/lib/downloads/pace/forecast';
import { timeLeft } from '#mobile/lib/downloads/pace/time-left';
import { DOT } from './dot';

/** A download that has not finished: `progress` runs from 0 to 1 and is
 *  negative while it is not known. */
export interface Transfer {
  item: MediaItem;
  progress: number;
  mode: DownloadingMode | 'paused' | 'queued';
}

interface Unfinished {
  downloading: readonly Transfer[];
  paused: readonly Omit<Transfer, 'mode'>[];
  queuedItems: readonly MediaItem[];
}

/** Every download that has not finished: the ones moving, the ones paused, then
 *  the ones waiting their turn. */
export function transfersOf({ downloading, paused, queuedItems }: Unfinished): Transfer[] {
  return [
    ...downloading,
    ...paused.map(({ item, progress }): Transfer => ({ item, progress, mode: 'paused' })),
    ...queuedItems.map((item): Transfer => ({ item, progress: -1, mode: 'queued' })),
  ];
}

/** What words are said with: the language, a size in it, and the bytes a second
 *  that arrive. */
export interface Telling {
  t: Translate;
  bytes: (bytes: number) => string;
  rate: number | null;
}

type Standing = Pick<Transfer, 'mode' | 'progress'> & Pick<Arrival, 'seconds'>;

/** That the server prepares the file, and how far it is once that is known. */
export function preparingWords(t: Translate, progress: number): string {
  const label = t('offline.preparing');
  return progress < 0 ? label : `${label}${DOT}${Math.round(progress * 100)}%`;
}

function queuedWords({ t }: Telling, { seconds }: Standing): string {
  return seconds === null
    ? t('offline.queued')
    : t('offline.readyIn', { time: timeLeft(t, seconds) });
}

/** What arrives in a second, or null while nothing does. */
export function speedOf({ t, bytes, rate }: Telling): string | null {
  return rate ? t('offline.speed', { size: bytes(rate) }) : null;
}

function movingWords(telling: Telling, { seconds }: Standing): string {
  const speed = speedOf(telling);
  if (!speed) {
    return remaining(telling, null);
  }
  return seconds === null ? speed : `${remaining(telling, seconds)}${DOT}${speed}`;
}

/** The time until everything asked for is here, or why it cannot be told. */
export function remaining({ t, rate }: Telling, seconds: number | null): string {
  if (seconds !== null) {
    return t('offline.timeLeft', { time: timeLeft(t, seconds) });
  }
  return t(rate === 0 ? 'offline.stalled' : 'offline.measuring');
}

/** Where a transfer stands: the time it still takes and its speed, or what it
 *  waits for. */
export function standingOf(telling: Telling, standing: Standing): string {
  switch (standing.mode) {
    case 'paused':
      return telling.t('offline.paused');
    case 'preparing':
      return preparingWords(telling.t, standing.progress);
    case 'queued':
      return queuedWords(telling, standing);
    default:
      return movingWords(telling, standing);
  }
}
