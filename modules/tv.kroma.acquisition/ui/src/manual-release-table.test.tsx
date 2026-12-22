// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { IndexerAnswer } from './indexer-report';
import { ManualReleaseTable } from './manual-release-table.component';
import { manualRelease } from './release.fixture';
import type { ManualReleaseView } from './schemas';
import { isHeld, onStage, pressButton } from './stage.fixture';

const answer = (error: string | null): IndexerAnswer => ({
  id: 'i1',
  name: 'Prowl',
  found: 0,
  error,
  elapsedMs: 120,
});

function list(
  releases: ManualReleaseView[],
  offer: { indexers?: IndexerAnswer[]; canGrab?: boolean; busy?: boolean } = {},
) {
  const { indexers = [], canGrab = true, busy = false } = offer;
  const onGrab = vi.fn();
  onStage(
    <ManualReleaseTable
      found={{ releases, indexers }}
      canGrab={canGrab}
      busy={busy}
      onGrab={onGrab}
    />,
  );
  return onGrab;
}

describe('a free search that found nothing', () => {
  it('says no release matched', () => {
    list([], { indexers: [answer(null), answer('timed out')] });

    expect(screen.getByText('requests.noReleases')).toBeTruthy();
  });

  it('says no indexer answered when every one failed', () => {
    list([], { indexers: [answer('timed out')] });

    expect(screen.getByText('requests.indexersAllFailed')).toBeTruthy();
  });
});

describe('a release a free search found', () => {
  it('says what its name was read as', () => {
    list([manualRelease({ season: 1, episode: 7, resolution: '1080p', codec: 'HEVC' })]);

    expect(screen.getByText('S01E07')).toBeTruthy();
    expect(screen.getByText('1080p')).toBeTruthy();
    expect(screen.getByText('HEVC')).toBeTruthy();
  });

  it('is downloaded from its row', () => {
    const release = manualRelease({ downloadUrl: null, detailsUrl: 'https://indexer.test/1' });
    const onGrab = list([release]);

    pressButton('requests.grab');

    expect(onGrab).toHaveBeenCalledWith(release);
  });

  it('waits while another download starts', () => {
    list([manualRelease()], { busy: true });

    expect(isHeld('requests.grab')).toBe(true);
  });

  it('has no download without a link, or for an account that may not take one', () => {
    list([manualRelease({ downloadUrl: null })]);
    list([manualRelease()], { canGrab: false });

    expect(screen.queryByRole('button', { name: 'requests.grab' })).toBeNull();
  });
});
