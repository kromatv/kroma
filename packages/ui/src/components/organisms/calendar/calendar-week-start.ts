import { flagRegion } from '@kromatv/i18n';
import { z } from 'zod';
import type { CalendarWeekday } from './calendar-dates';

const WEEK_INFO = z.object({ firstDay: z.number().int().min(1).max(7) });

const SATURDAY = new Set('AF BH DJ DZ EG IQ IR JO KW LY OM QA SD SY'.split(' '));
const SUNDAY = new Set(
  'AG AS BD BR BS BT BW BZ CA CO DM DO ET GT GU HK HN ID IL IN JM JP KE KH KR LA MH MM MO MT MX MZ NI NP PA PE PH PK PR PT PY SA SG SV TH TT TW UM US VE VI WS YE ZA ZW'.split(
    ' ',
  ),
);

function weekInfoOf(locale: string): unknown {
  try {
    const tag = new Intl.Locale(locale);
    const read: unknown = Reflect.get(tag, 'getWeekInfo');
    return typeof read === 'function' ? Reflect.apply(read, tag, []) : Reflect.get(tag, 'weekInfo');
  } catch {
    return null;
  }
}

/** The first day of the week where `region` is, from CLDR: what an engine
 *  without `Intl.Locale#getWeekInfo` falls back on. */
export function regionWeekStart(region: string | null): CalendarWeekday {
  if (region === 'MV') {
    return 5;
  }
  if (region !== null && SATURDAY.has(region)) {
    return 6;
  }
  return region !== null && SUNDAY.has(region) ? 0 : 1;
}

/** The day a week starts on for a reader of `locale`: what `Intl` says where the
 *  engine knows, else the CLDR table for the country the tag names or is most
 *  likely written in. */
export function localeWeekStart(locale: string): CalendarWeekday {
  const info = WEEK_INFO.safeParse(weekInfoOf(locale));
  if (!info.success) {
    return regionWeekStart(flagRegion(locale));
  }
  return toWeekday(info.data.firstDay);
}

function toWeekday(firstDay: number): CalendarWeekday {
  const days: readonly CalendarWeekday[] = [1, 2, 3, 4, 5, 6, 0];
  return days[firstDay - 1] ?? 1;
}
