import { describe, expect, it } from 'vitest';
import { askedEpisodes, withRequest } from './filed-requests';
import { heldSeason, wantedSeason, wantedShow } from './title-stage.fixture';

const view = wantedShow({
  seasons: [heldSeason(1), wantedSeason(2), wantedSeason(3), wantedSeason(4, { requested: true })],
});

const requested = (seasons: typeof view.seasons) =>
  seasons.filter((one) => one.requested).map((one) => one.number);

describe('a title once it was asked for', () => {
  it('has the seasons named as requested, and says where the request is', () => {
    const after = withRequest(view, { status: 'approved', seasons: [2] });

    expect(after.requestStatus).toBe('approved');
    expect(requested(after.seasons)).toEqual([2, 4]);
  });

  it('has every season still missing as requested when none was named', () => {
    const after = withRequest(view, { status: 'pending', seasons: null });

    expect(requested(after.seasons)).toEqual([2, 3, 4]);
  });

  it('keeps its seasons as they were when only episodes were asked for', () => {
    const after = withRequest(view, {
      status: 'pending',
      seasons: null,
      episodes: [{ season: 2, episode: 1 }],
    });

    expect(after).toEqual({ ...view, requestStatus: 'pending' });
  });
});

it('gathers the episodes asked for over several requests', () => {
  const keys = askedEpisodes([
    { status: 'pending', seasons: null, episodes: [{ season: 1, episode: 2 }] },
    { status: 'pending', seasons: [3] },
    { status: 'pending', seasons: null, episodes: [{ season: 2, episode: 4 }] },
  ]);

  expect([...keys]).toEqual(['1-2', '2-4']);
});
