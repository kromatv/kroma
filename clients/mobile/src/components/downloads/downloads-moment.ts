import { continueLabel } from '@kromatv/core';
import type { MediaItem } from '@kromatv/client/media';
import type { LiveActivity } from '@kromatv/widgets/activities';
import type { Arrival } from '#mobile/lib/downloads/pace/forecast';
import { DOT } from './dot';
import { remaining, speedOf, standingOf, type Telling, type Transfer } from './transfers';

type Clock = Pick<LiveActivity, 'elapsed' | 'total' | 'runs'>;

/** The downloads as their Live Activity tells them: the one under way, how many
 * titles are left with it, and when they are here: all of them together, or the
 * last one by itself. */
export interface Run {
  current: Transfer;
  whole: Arrival;
  titles: number;
  telling: Telling;
  language: string;
}

function clockOf({ current, whole }: Run): Clock {
  const share = whole.total ? whole.done / whole.total : 0;
  if (whole.seconds === null || share >= 1) {
    return { elapsed: share, total: 1, runs: false };
  }
  const total = whole.seconds / (1 - share);
  return { elapsed: total - whole.seconds, total, runs: current.mode === 'downloading' };
}

function nameOf(item: MediaItem): string {
  const { title, detail } = continueLabel(item);
  return [title, detail].filter(Boolean).join(DOT);
}

function headline(run: Run): Pick<LiveActivity, 'title' | 'detail'> {
  const { current, whole, titles, telling } = run;
  if (titles > 1) {
    const title = telling.t('content.titleCount', { count: titles });
    return { title, detail: nameOf(current.item) };
  }
  const { title, detail } = continueLabel(current.item);
  const size = whole.total ? telling.bytes(whole.total) : null;
  return { title, detail: [detail, size].filter(Boolean).join(DOT) };
}

function detailOf({ current, whole, telling }: Run, detail: string): string {
  if (current.mode !== 'downloading') {
    return standingOf(telling, { ...current, seconds: whole.seconds });
  }
  return whole.seconds === null ? remaining(telling, null) : detail;
}

/** What the Live Activity says of the downloads under way. */
export function downloadsMoment(run: Run): LiveActivity {
  const { t } = run.telling;
  const { title, detail } = headline(run);
  return {
    kind: 'downloads',
    href: 'kroma://downloads',
    labels: {
      pause: t('offline.pause'),
      resume: t('offline.resume'),
      timeLeft: t('offline.timeLeft', { time: '{time}' }),
      late: t('offline.measuring'),
    },
    language: run.language,
    pace: speedOf(run.telling),
    title,
    detail: detailOf(run, detail),
    ...clockOf(run),
    resting: run.current.mode === 'paused',
  };
}

/** What it says for a while once the last of them is on the phone. */
export function doneMoment(last: LiveActivity, detail: string): LiveActivity {
  return { ...last, detail, elapsed: 1, total: 1, runs: false, resting: false };
}
