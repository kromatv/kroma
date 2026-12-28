import { useDownloads } from '#mobile/lib/downloads';
import { useT } from '#mobile/lib/i18n';
import type { Transfer } from './transfers';

/** What pauses a transfer or takes it up again, and nothing for one that waits
 *  its turn. */
export function useTurn({ item, mode }: Transfer) {
  const t = useT();
  const { pause, resume } = useDownloads();
  if (mode === 'queued') {
    return null;
  }
  return mode === 'paused'
    ? ({
        icon: 'player-play-filled',
        label: t('offline.resume'),
        run: () => resume(item.id),
      } as const)
    : ({
        icon: 'player-pause-filled',
        label: t('offline.pause'),
        run: () => pause(item.id),
      } as const);
}
