import type { MediaItem } from '@kromatv/client/media';
import type { Translate } from '@kromatv/i18n';
import type { DownloadingMode } from '#mobile/lib/downloads';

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

function downloadingLabel(t: Translate, progress: number): string {
  if (progress < 0) {
    return t('offline.downloading', { percent: '' }).replace('%', '').trim();
  }
  return t('offline.downloading', { percent: Math.round(progress * 100) });
}

/** Where a transfer stands, with the share done once it is known. */
export function transferLabel(t: Translate, { progress, mode }: Omit<Transfer, 'item'>): string {
  if (mode === 'queued') {
    return t('offline.queued');
  }
  if (mode === 'downloading') {
    return downloadingLabel(t, progress);
  }
  const label = t(mode === 'paused' ? 'offline.paused' : 'offline.preparing');
  return progress < 0 ? label : `${label} · ${Math.round(progress * 100)}%`;
}
