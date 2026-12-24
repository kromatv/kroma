import { describe, expect, it } from 'vitest';
import { calendarMonths } from '#admin/features/requests/upcoming-months';
import { airing } from '#admin/shared/titles/requests.fixture';

describe('calendarMonths', () => {
  it('groups the entries by the month they air in, keeping their order', () => {
    const months = calendarMonths(
      [
        airing({ airDate: '2027-01-14' }),
        airing({ airDate: '2027-01-21', episode: 2 }),
        airing({ airDate: '2027-02-04', episode: 4 }),
      ],
      'en',
    );

    expect(months.map((month) => month.items.map((entry) => entry.episode))).toEqual([[1, 2], [4]]);
    expect(months[0]?.label).toMatch(/January/);
  });

  it('leaves out an entry with no date', () => {
    expect(calendarMonths([airing({})], 'en')).toEqual([]);
  });
});
