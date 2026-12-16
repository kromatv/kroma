import type { CalendarEntry } from '@kromatv/client/requests';
import { describe, expect, it } from 'vitest';
import { calendarMonths } from '#admin/features/requests/upcoming-months';

const ENTRY: CalendarEntry = {
  requestId: null,
  tmdbId: 126308,
  kind: 'show',
  title: 'Shogun',
  year: 2024,
  posterUrl: null,
  season: 2,
  episode: 1,
  episodeTitle: null,
  airDate: '2027-01-14',
  status: 'pending',
};

function airing(airDate: string | null, episode: number): CalendarEntry {
  return { ...ENTRY, airDate, episode };
}

describe('calendarMonths', () => {
  it('groups the entries by the month they air in, keeping their order', () => {
    const months = calendarMonths(
      [airing('2027-01-14', 1), airing('2027-01-21', 2), airing('2027-02-04', 4)],
      'en',
    );

    expect(months.map((month) => month.items.map((entry) => entry.episode))).toEqual([[1, 2], [4]]);
    expect(months[0]?.label).toMatch(/January/);
  });

  it('leaves out an entry with no date', () => {
    expect(calendarMonths([airing(null, 1)], 'en')).toEqual([]);
  });
});
