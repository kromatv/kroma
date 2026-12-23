import { intlLocale } from '@kromatv/i18n';
import type { Lang } from '#status/lib/words';

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** Writes times, spans of time and shares the way one language does. */
export function speaker(lang: Lang) {
  const tag = intlLocale(lang);
  const date = new Intl.DateTimeFormat(tag, { dateStyle: 'long' });
  const time = new Intl.DateTimeFormat(tag, { timeStyle: 'short' });
  const share = new Intl.NumberFormat(tag, { style: 'percent', maximumFractionDigits: 2 });
  const names = new Intl.ListFormat(tag, { type: 'conjunction' });
  const parts = new Intl.ListFormat(tag, { type: 'unit', style: 'narrow' });
  const count = (value: number, unit: 'day' | 'hour' | 'minute') =>
    new Intl.NumberFormat(tag, { style: 'unit', unit, unitDisplay: 'short' }).format(value);
  const lasting = (seconds: number) => {
    const whole = Math.max(MINUTE, Math.round(seconds / MINUTE) * MINUTE);
    const days = Math.floor(whole / DAY);
    const hours = Math.floor((whole % DAY) / HOUR);
    const minutes = Math.floor((whole % HOUR) / MINUTE);
    return parts.format([
      ...(days ? [count(days, 'day')] : []),
      ...(hours ? [count(hours, 'hour')] : []),
      ...(minutes && !days ? [count(minutes, 'minute')] : []),
    ]);
  };
  return {
    date: (secs: number) => date.format(secs * 1000),
    time: (secs: number) => time.format(secs * 1000),
    share: (part: number) => share.format(part === 1 ? 1 : Math.min(0.9999, part)),
    names: (all: readonly string[]) => names.format(all),
    lasting,
  };
}

export type Speaker = ReturnType<typeof speaker>;
