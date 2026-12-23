import type { Translate } from '@kromatv/i18n';

/** `1` reads as "Normal", every other rate as "1.25×". */
export function speedLabel(t: Translate, rate: number): string {
  return rate === 1 ? t('player.normalSpeed') : `${rate}×`;
}
