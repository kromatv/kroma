import type { Translate } from '@kromatv/i18n';
import { formatTimecode } from '@kromatv/ui/intl';

/** What Play says on a film or an episode: the television it lands on when
 *  one is driven, else where it picks up, else play alone. */
export function itemPlayLabel(
  t: Translate,
  { device, resumeSec }: Readonly<{ device: string | undefined; resumeSec: number }>,
): string {
  if (device) {
    return t('cast.playOn', { device });
  }
  if (resumeSec > 0) {
    return t('player.resumeAt', { time: formatTimecode(resumeSec) });
  }
  return t('player.play');
}
