// @vitest-environment jsdom

import type { CalendarEntry } from '@kromatv/client/requests';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { answeringClient, ConsoleStage } from '#admin/shared/platform/console.fixture';
import { UpcomingList } from '#admin/features/requests/upcoming-list.component';

afterEach(cleanup);

function airing(fields: Partial<CalendarEntry>): CalendarEntry {
  return {
    requestId: null,
    tmdbId: 126308,
    kind: 'show',
    title: 'Shogun',
    year: 2024,
    posterUrl: null,
    season: 2,
    episode: 1,
    episodeTitle: null,
    airDate: null,
    status: 'pending',
    ...fields,
  };
}

function upcoming(calendar: CalendarEntry[]) {
  const client = answeringClient({ 'GET /requests/calendar': calendar });
  render(
    <ConsoleStage client={client}>
      <UpcomingList />
    </ConsoleStage>,
  );
}

describe('UpcomingList', () => {
  it('heads each month with its name, in the order the entries air', async () => {
    upcoming([
      airing({ airDate: '2027-01-14' }),
      airing({ episode: 2, airDate: '2027-01-21' }),
      airing({ episode: 3, airDate: '2027-03-04' }),
    ]);

    const months = await screen.findAllByRole('heading');

    expect(months.map((month) => month.textContent)).toEqual([
      expect.stringMatching(/January/),
      expect.stringMatching(/March/),
    ]);
    expect(screen.getAllByRole('link')).toHaveLength(3);
  });

  it('leaves out an entry with no date', async () => {
    upcoming([airing({ airDate: '2027-01-14' }), airing({ title: 'Severance' })]);

    expect(await screen.findByText('Shogun')).toBeTruthy();
    expect(screen.queryByText('Severance')).toBeNull();
  });

  it('says nothing is on the horizon when the calendar is empty', async () => {
    upcoming([]);

    expect(await screen.findByText('Nothing on the horizon')).toBeTruthy();
  });
});
