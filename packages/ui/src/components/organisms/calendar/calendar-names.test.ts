import { describe, expect, it, vi } from 'vitest';
import { calendarNames } from './calendar-names';
import { localeWeekStart, regionWeekStart } from './calendar-week-start';

describe('calendar names', () => {
  it('writes the month, the date and the weekdays in the reader language', () => {
    const names = calendarNames('fr');

    expect(names.caption('2026-11')).toBe('novembre 2026');
    expect(names.fullDate('2026-11-29')).toBe('dimanche 29 novembre 2026');
    expect(names.weekdayLong(1)).toBe('lundi');
    expect(names.monthName('2026-02')).toBe('février');
  });

  it('writes a day as its number alone, in Western digits whatever the language', () => {
    expect(calendarNames('ja').dayNumber('2026-11-09')).toBe('9');
    expect(calendarNames('ar-EG').dayNumber('2026-11-29')).toBe('29');
  });

  it('writes the bare date and numbers where the engine has no formatter for the language', () => {
    const names = calendarNames('!!');

    expect(names.caption('2026-11')).toBe('2026-11');
    expect(names.fullDate('2026-11-29')).toBe('2026-11-29');
    expect(names.dayNumber('2026-11-09')).toBe('9');
    expect(names.monthName('2026-02')).toBe('02');
    expect(names.weekdayShort(1)).toBe('1');
  });

  it('starts the week where the reader does', () => {
    expect(localeWeekStart('en')).toBe(0);
    expect(localeWeekStart('fr')).toBe(1);
    expect(localeWeekStart('fa')).toBe(6);
  });

  it.each([
    ['a method', { getWeekInfo: () => ({ firstDay: 3 }) }],
    ['a property', { weekInfo: { firstDay: 3 } }],
  ])('reads the week off an engine that has it as %s of the locale', (_form, locale) => {
    vi.stubGlobal('Intl', {
      Locale: vi.fn(function Locale() {
        return locale;
      }),
    });

    expect(localeWeekStart('en')).toBe(3);
  });

  it('falls back on the country a week starts in where the engine cannot say', () => {
    expect(regionWeekStart('US')).toBe(0);
    expect(regionWeekStart('EG')).toBe(6);
    expect(regionWeekStart('MV')).toBe(5);
    expect(regionWeekStart('FR')).toBe(1);
    expect(regionWeekStart(null)).toBe(1);
  });
});
