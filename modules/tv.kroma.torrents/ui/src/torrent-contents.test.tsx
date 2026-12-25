// @vitest-environment jsdom

import type { TorrentAnalysis } from '@kromatv/module-acquisition/schemas';
import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { aFile, anEpisode, MIXED_TORRENT } from './contents.fixture';
import { open, press } from './module-stage.fixture';
import type { EpisodeInfo } from './schemas';
import { TorrentContents } from './torrent-contents.component';

const NAMED: EpisodeInfo = {
  episode: 1,
  name: 'Good News About Hell',
  overview: null,
  airDate: null,
  stillUrl: null,
};

function season(...episodes: number[]): TorrentAnalysis {
  return { kind: 'season', seasons: [1], files: episodes.map((one) => anEpisode(1, one)) };
}

function show(analysis: TorrentAnalysis, episodes: EpisodeInfo[] = []) {
  return open(
    <TorrentContents
      analysis={analysis}
      episodes={{ season: 1, byNumber: new Map(episodes.map((one) => [one.episode, one])) }}
    />,
  );
}

async function choose(analysis: TorrentAnalysis, chosen: number[]) {
  const asked: number[][] = [];
  await open(
    <TorrentContents
      analysis={analysis}
      selection={{
        selected: new Set(chosen),
        onSelectedChange: (next) => asked.push([...next].sort((a, b) => a - b)),
      }}
    />,
  );
  return asked;
}

const gigabytes = (size: string) => `format.size.gigabytes ${JSON.stringify({ size })}`;

const checked = (name: string) => screen.getByLabelText(name).getAttribute('aria-checked');

afterEach(cleanup);

describe('what a torrent holds', () => {
  it('heads each season, the film and the extras', async () => {
    await show(MIXED_TORRENT);

    expect(screen.getByText('contents.season {"season":1,"count":2}')).toBeTruthy();
    expect(screen.getByText('contents.season {"season":2,"count":2}')).toBeTruthy();
    expect(screen.getByText('contents.film')).toBeTruthy();
    expect(screen.getByText('contents.extras {"count":1}')).toBeTruthy();
  });

  it('counts the videos of the whole torrent once there are two groups of them', async () => {
    await show(MIXED_TORRENT);

    expect(screen.getByText('contents.videos {"count":5}')).toBeTruthy();
  });

  it('draws a single file with no heading and no total', async () => {
    await show({ kind: 'movie', seasons: [], files: [aFile()] });

    expect(screen.getByText('film.mkv')).toBeTruthy();
    expect(screen.queryByText('contents.film')).toBeNull();
    expect(screen.queryByText(/contents.videos/)).toBeNull();
  });

  it('names a file by its name, and says its whole path to a screen reader', async () => {
    await show(season(1, 2));

    expect(screen.getByText('e1.mkv')).toBeTruthy();
    expect(screen.getByLabelText('Show/S1/e1.mkv')).toBeTruthy();
    expect(screen.getByText('E01')).toBeTruthy();
  });

  it('names an episode the provider knows, with its file under it', async () => {
    await show(season(1, 2), [NAMED]);

    expect(screen.getByText('Good News About Hell')).toBeTruthy();
    expect(screen.getByText('e1.mkv')).toBeTruthy();
    expect(screen.getByText('e2.mkv')).toBeTruthy();
  });

  it('draws the still and the air date of an episode that has them', async () => {
    await show(season(1), [
      { ...NAMED, stillUrl: 'http://kroma.test/still.jpg', airDate: '2022-02-18T12:00:00Z' },
    ]);

    const still = document.querySelector('img');

    expect(still?.getAttribute('src')).toBe('http://kroma.test/still.jpg');
    expect(screen.getByText('2/18/22')).toBeTruthy();
  });

  it('keeps a frame for the still of an episode once the season is known', async () => {
    await show(season(1));

    expect(document.querySelector('svg')).toBeNull();

    cleanup();
    await show(season(1), [NAMED]);

    expect(document.querySelector('svg')).not.toBeNull();
  });

  it('weighs a group of several files beside its heading, never a file alone', async () => {
    await show(MIXED_TORRENT);

    expect(screen.getAllByText(gigabytes('2.0'))).toHaveLength(2);
    expect(screen.getAllByText(gigabytes('1.0'))).toHaveLength(5);
  });

  it('offers nothing to tick when it is only shown', async () => {
    await show(MIXED_TORRENT);

    expect(screen.queryAllByRole('checkbox')).toEqual([]);
  });
});

describe('choosing what a torrent downloads', () => {
  it('ticks and unticks one file', async () => {
    const asked = await choose(season(1, 2), [101]);

    await press('e1.mkv');
    await press('e2.mkv');

    expect(checked('e1.mkv')).toBe('true');
    expect(checked('e2.mkv')).toBe('false');
    expect(asked).toEqual([[], [101, 102]]);
  });

  it('takes a whole season from its heading, half ticked while one is missing', async () => {
    const asked = await choose(season(1, 2), [101]);
    const heading = 'contents.season {"season":1,"count":2}';

    await press(heading);

    expect(checked(heading)).toBe('mixed');
    expect(asked).toEqual([[101, 102]]);
  });

  it('drops a whole season that was taken', async () => {
    const asked = await choose(season(1, 2), [101, 102]);
    const heading = 'contents.season {"season":1,"count":2}';

    await press(heading);

    expect(checked(heading)).toBe('true');
    expect(asked).toEqual([[]]);
  });

  it('takes every video from the total, and never the extras', async () => {
    const asked = await choose(MIXED_TORRENT, []);

    await press('contents.selectAll');

    expect(checked('contents.selectAll')).toBe('false');
    expect(asked).toEqual([[1, 101, 102, 201, 202]]);
    expect(screen.queryByRole('checkbox', { name: 'readme.nfo' })).toBeNull();
  });

  it('weighs what is ticked, in the total and beside each heading', async () => {
    await choose(MIXED_TORRENT, [101, 102, 201]);

    expect(screen.getByText('contents.selected {"count":3,"total":5}')).toBeTruthy();
    expect(screen.getByText(gigabytes('3.0'))).toBeTruthy();
    expect(screen.getByText(gigabytes('2.0'))).toBeTruthy();
  });
});
