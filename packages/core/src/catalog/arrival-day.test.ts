import { describe, expect, it } from 'vitest';
import { createTranslator } from '../i18n';
import { arrivalDay, arrivalDays, arrivalNote } from './arrival-day';

const NOW = new Date(2026, 11, 28, 9);
const t = createTranslator('en');

const told = (day: number, hour = 23, locale = 'en') =>
  arrivalDay(new Date(2026, 11, day, hour).toISOString(), { t, locale, now: NOW });

describe('the day an episode arrived', () => {
  it('is told by the calendar, not by how many hours ago', () => {
    expect(told(28, 1)).toBe('Today');
    expect(told(27, 23)).toBe('Yesterday');
    expect(told(27, 0)).toBe('Yesterday');
  });

  it('is today for a server whose clock runs ahead', () => {
    expect(told(29)).toBe('Today');
  });

  it('is the weekday within the week, then the date', () => {
    expect(told(26)).toBe('Saturday');
    expect(told(22)).toBe('Tuesday');
    expect(told(21)).toBe('Dec 21');
  });

  it('is told in the language of the page', () => {
    expect(told(26, 12, 'fr')).toBe('samedi');
  });
});

const arrival = (day: number, count = 1) => ({
  season: 2,
  episode: 4,
  count,
  at: new Date(2026, 11, day, 12).toISOString(),
});

describe('the days of a row of arrivals', () => {
  it('open where the day before is another', () => {
    const reading = { t, locale: 'en', now: NOW };

    expect(arrivalDays([arrival(28), arrival(28), arrival(27), undefined], reading)).toEqual([
      { day: 'Today', opens: true },
      { day: 'Today', opens: false },
      { day: 'Yesterday', opens: true },
      { day: '', opens: true },
    ]);
  });
});

describe('what is new in a show', () => {
  it('is its season, or what the server says of several episodes', () => {
    expect(arrivalNote(t, { arrival: arrival(28), note: 'S2 · E4' })).toBe('Season 2');
    expect(arrivalNote(t, { arrival: arrival(28, 3), note: '3 new episodes' })).toBe(
      '3 new episodes',
    );
    expect(arrivalNote(t, { arrival: arrival(28, 3) })).toBe('');
    expect(arrivalNote(t, {})).toBe('');
  });
});
