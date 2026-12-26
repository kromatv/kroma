import { describe, expect, it } from 'vitest';
import {
  addDays,
  addMonths,
  daysOfWeek,
  isoWeekOf,
  monthAfter,
  todayIn,
  weekdayOf,
  weeksOf,
} from './calendar-dates';

describe('calendar dates', () => {
  it('steps over the end of a month and of a year', () => {
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('keeps the day of the month across months, clamped to the shorter one', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2024-03-31', -1)).toBe('2024-02-29');
    expect(addMonths('2026-11-15', 12)).toBe('2027-11-15');
  });

  it('counts months across a year', () => {
    expect(monthAfter('2026-12', 1)).toBe('2027-01');
    expect(monthAfter('2026-01', -1)).toBe('2025-12');
    expect(monthAfter('2026-11', 14)).toBe('2028-01');
  });

  it('reads the weekday of a date, Sunday first', () => {
    expect(weekdayOf('2026-11-29')).toBe(0);
    expect(weekdayOf('2026-11-30')).toBe(1);
  });

  it('lays a month out in whole weeks from the first day of the week', () => {
    const weeks = weeksOf('2026-11', { weekStart: 1, fixedWeeks: false });

    expect(weeks).toHaveLength(6);
    expect(weeks[0]?.[0]).toBe('2026-10-26');
    expect(weeks.at(-1)?.at(-1)).toBe('2026-12-06');
  });

  it('draws only the weeks a month reaches, unless the weeks are fixed', () => {
    expect(weeksOf('2026-02', { weekStart: 0, fixedWeeks: false })).toHaveLength(4);
    expect(weeksOf('2026-02', { weekStart: 0, fixedWeeks: true })).toHaveLength(6);
  });

  it('names the week by its Thursday, as ISO 8601 does', () => {
    expect(isoWeekOf('2026-01-01')).toBe(1);
    expect(isoWeekOf('2026-12-31')).toBe(53);
    expect(isoWeekOf('2027-01-03')).toBe(53);
    expect(isoWeekOf('2027-01-04')).toBe(1);
  });

  it('orders the weekdays from the first day of the week', () => {
    expect(daysOfWeek(6)).toEqual([6, 0, 1, 2, 3, 4, 5]);
  });

  it('reads today in the zone it is asked for', () => {
    const at = Date.UTC(2026, 10, 29, 23, 30);

    expect(todayIn('Asia/Tokyo', at)).toBe('2026-11-30');
    expect(todayIn('America/Los_Angeles', at)).toBe('2026-11-29');
  });

  it('reads today off the device in a zone the engine does not know', () => {
    expect(todayIn('Mars/Base', new Date(2026, 10, 29, 12).getTime())).toBe('2026-11-29');
  });
});
