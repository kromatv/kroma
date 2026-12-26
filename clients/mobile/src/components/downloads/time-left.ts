import type { Translate } from '@kromatv/i18n';
import { formatDuration } from '@kromatv/ui/intl';

const STEP = 5;
const MINUTE = 60;

const upTo = (seconds: number, step: number) => Math.max(step, Math.ceil(seconds / step) * step);

/** `seconds` until a download ends, no finer than one can hold to: five seconds
 * at a time under a minute, a minute at a time from there. */
export function timeLeft(t: Translate, seconds: number): string {
  const close = upTo(seconds, STEP);
  return close < MINUTE
    ? t('format.durationSeconds', { seconds: close })
    : formatDuration(t, upTo(seconds, MINUTE) * 1000);
}
