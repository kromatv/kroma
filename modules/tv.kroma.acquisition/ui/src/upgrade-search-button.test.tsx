// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { JudgedFile } from './judgement-schemas';
import { scoredRelease } from './release.fixture';
import { evaluation } from './rules.fixtures';
import { onStage, pressButton } from './stage.fixture';
import { UpgradeSearchButton } from './upgrade-search-button.component';

const SEARCH = 'POST /acquisition/titles/show/126308/search';
const RELEASES = { releases: [scoredRelease()], indexers: [] };

const below = (season: number, episode: number): JudgedFile => ({
  fileId: `f${season}-${episode}`,
  season,
  episode,
  evaluation: evaluation('webdl-720p', 2),
  belowTarget: true,
});

function improve(files: JudgedFile[], permissions: string[] = []) {
  const stage = onStage(
    <UpgradeSearchButton kind="show" tmdbId={126308} title="Shogun" files={files} />,
    { [SEARCH]: RELEASES },
    permissions,
  );
  pressButton('acq.improveNow');
  return stage;
}

describe('looking for a better file of a title', () => {
  it.each([
    { what: 'the show', files: [below(1, 7), below(2, 1)], scope: { kind: 'all' }, unit: '' },
    {
      what: 'the season',
      files: [below(1, 7), below(1, 8)],
      scope: { kind: 'season', season: 1 },
      unit: ' S01',
    },
    {
      what: 'the episode',
      files: [below(1, 7)],
      scope: { kind: 'episode', season: 1, episode: 7 },
      unit: ' S01E07',
    },
  ])('searches $what its files under the goal share', async ({ files, scope, unit }) => {
    const { requests } = improve(files);

    const heading = `acq.searchFor {"subject":"Shogun${unit}"}`;
    expect(await screen.findByRole('heading', { name: heading })).toBeTruthy();
    expect(requests).toEqual([{ route: SEARCH, body: { scope } }]);
  });

  it('offers the download only to an account that may take one', async () => {
    improve([below(1, 7)], ['requests.manage']);

    expect(await screen.findByRole('button', { name: 'acq.grab.take' })).toBeTruthy();
  });

  it('closes on the results', async () => {
    improve([below(1, 7)]);
    await screen.findByText('Shogun.S01E01.1080p.WEB-DL');

    pressButton('common.close');

    expect(screen.queryByRole('heading', { name: /acq\.searchFor/ })).toBeNull();
  });
});
