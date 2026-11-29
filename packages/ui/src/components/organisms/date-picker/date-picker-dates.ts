import type { Translate } from '@kromatv/i18n';
import { instantOf } from '#ui/components/organisms/calendar/calendar-dates';
import { dateFormat } from '#ui/components/organisms/calendar/calendar-names';

/** How a date picker writes the days it holds, in `locale`: one date with its
 *  month spelled out, a span's two ends with their months cut short. Nothing
 *  held writes nothing. */
export function dayWriter(locale: string, t: Translate) {
  const long = dateFormat(locale, { year: 'numeric', month: 'long', day: 'numeric' });
  const short = dateFormat(locale, { year: 'numeric', month: 'short', day: 'numeric' });
  const end = (date: string) => short?.format(instantOf(date)) ?? date;
  return (days: readonly string[]): string | undefined => {
    const [first, last] = days;
    if (first === undefined) {
      return undefined;
    }
    if (last === undefined) {
      return long?.format(instantOf(first)) ?? first;
    }
    return t('datePicker.range', { from: end(first), to: end(last) });
  };
}
