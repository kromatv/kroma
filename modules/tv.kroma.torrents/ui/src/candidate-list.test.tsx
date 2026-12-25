// @vitest-environment jsdom

import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CandidateList } from './candidate-list.component';
import { aCandidate } from './manual-grab.fixture';
import { mount, press } from './module-stage.fixture';
import type { MatchCandidateView } from './schemas';

const DUNE = aCandidate({ tmdbId: 1, title: 'Dune' });
const PART_TWO = aCandidate({ tmdbId: 2, title: 'Dune: Part Two' });

function list(candidates: MatchCandidateView[] | null, { searching = false } = {}) {
  const onPick = vi.fn();
  mount(
    <CandidateList
      searching={searching}
      candidates={candidates}
      currentTmdbId={2}
      maxH={300}
      onPick={onPick}
    />,
  );
  return onPick;
}

afterEach(cleanup);

describe('the titles a search found', () => {
  it('marks the one the download has', () => {
    list([DUNE, PART_TWO]);

    const [before] = document.body.textContent.split('downloads.linkCurrent');

    expect(before).toContain('Part Two');
    expect(screen.getAllByText('downloads.linkCurrent')).toHaveLength(1);
    expect(screen.queryByRole('progressbar')).toBeNull();
  });

  it('hands over the one that is picked', async () => {
    const onPick = list([DUNE]);

    await press('downloads.linkPick');

    expect(onPick).toHaveBeenCalledExactlyOnceWith(DUNE);
  });

  it('says that it is searching, and nothing found before it is done', () => {
    list([], { searching: true });

    expect(screen.getByRole('progressbar')).toBeTruthy();
    expect(screen.queryByText('downloads.linkNoResults')).toBeNull();
  });

  it('tells nothing found apart from nothing asked', () => {
    list(null);

    expect(screen.queryByText('downloads.linkNoResults')).toBeNull();

    cleanup();
    list([]);

    expect(screen.getByText('downloads.linkNoResults')).toBeTruthy();
  });
});
