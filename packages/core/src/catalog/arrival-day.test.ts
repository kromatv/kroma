import { describe, expect, it } from 'vitest';
import type { Locale } from '@kromatv/i18n';
import { createTranslator } from '../i18n';
import { arrivalDay, arrivalNote } from './arrival-day';

const NOW = new Date(2026, 11, 28, 9);
const t = createTranslator('en');

const told = (day: number, hour = 23, locale: Locale = 'en') =>
  arrivalDay(new Date(2026, 11, day, hour).toISOString(), {
    t: createTranslator(locale),
    locale,
    now: NOW,
  });

describe('the day an episode arrived', () => {
  it('is told by the calendar, not by how many hours ago', () => {
    expect(told(28, 1)).toBe('New today');
    expect(told(27, 23)).toBe('New yesterday');
    expect(told(27, 0)).toBe('New yesterday');
  });

  it('is today for a server whose clock runs ahead', () => {
    expect(told(29)).toBe('New today');
  });

  it('counts the days within a month, then gives the date', () => {
    expect(told(26)).toBe('2 days ago');
    expect(told(-1)).toBe('29 days ago');
    expect(told(-2)).toBe('Nov 28');
  });

  it('is told in the language of the page', () => {
    expect(told(27, 12, 'fr')).toBe('Ajouté hier');
    expect(told(25, 12, 'fr')).toBe('Il y a 3 jours');
  });
});

const arrival = (day: number, count = 1) => ({
  season: 2,
  episode: 4,
  count,
  at: new Date(2026, 11, day, 12).toISOString(),
});

describe('what is new in a show', () => {
  it('is where the episode stands, or what the server says of several', () => {
    expect(arrivalNote(t, { arrival: arrival(28), note: 'S2 · E4' })).toBe('Season 2, episode 4');
    expect(arrivalNote(t, { arrival: arrival(28, 3), note: '3 new episodes' })).toBe(
      '3 new episodes',
    );
    expect(arrivalNote(t, { arrival: arrival(28, 3) })).toBe('');
    expect(arrivalNote(t, {})).toBe('');
  });
});
