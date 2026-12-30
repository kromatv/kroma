import { describe, expect, it } from 'vitest';
import { mediaItem } from '#tv/shared/media.fixtures';
import { feedLines, heldSeasons, lineAt, openingOf, tellingLine } from './feed-lines';

const season = (number: number, count: number) => ({
  number,
  episodes: Array.from({ length: count }, (_, at) =>
    mediaItem({ id: `s${number}e${at + 1}`, season: number, episode: at + 1 }),
  ),
});

const keys = (...seasons: ReturnType<typeof season>[]) => feedLines(seasons).map(({ key }) => key);

describe('the lines of the episodes of a series', () => {
  it('are the episodes of every season, each season under its name', () => {
    expect(keys(season(1, 2), season(2, 1))).toEqual([
      'season:1',
      's1e1',
      's1e2',
      'season:2',
      's2e1',
    ]);
  });

  it('are the episodes alone when one season has any', () => {
    expect(keys(season(1, 2), season(2, 0))).toEqual(['s1e1', 's1e2']);
    expect(heldSeasons([season(1, 2), season(2, 0)])).toHaveLength(1);
  });

  it('start on the episode asked for, or on the first one', () => {
    const lines = feedLines([season(1, 2), season(2, 1)]);

    expect(lineAt(lines, 's2e1')).toBe(4);
    expect(lineAt(lines, undefined)).toBe(1);
    expect(lineAt(lines, 'gone')).toBe(1);
    expect(lineAt([], undefined)).toBe(0);
  });

  it('lead to the first episode of a season', () => {
    const lines = feedLines([season(1, 2), season(2, 1)]);

    expect(openingOf(lines, 2)).toBe('s2e1');
    expect(openingOf(lines, 3)).toBeUndefined();
  });

  it('tell of the episode the remote rested on, or of the one it is at after a jump', () => {
    const lines = feedLines([season(1, 2), season(2, 1)]);

    expect(tellingLine(lines, 1, 2).episode?.id).toBe('s1e1');
    expect(tellingLine(lines, 3, 4).episode?.id).toBe('s2e1');
    expect(tellingLine(lines, 9, 2).episode?.id).toBe('s1e2');
    expect(tellingLine([], 0, 0)).toEqual({ season: null, episode: null });
  });
});
