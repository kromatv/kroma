// @vitest-environment jsdom

import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { aRelease } from './manual-grab.fixture';
import { SearchPanel } from './manual-grab-search.component';
import { open, press } from './module-stage.fixture';
import type { IndexerSearch } from './use-indexer-search.hook';

async function panel(search: Partial<IndexerSearch> = {}) {
  const said: string[] = [];
  await open(
    <SearchPanel
      search={{
        query: 'dune',
        setQuery: (next) => said.push(`typed ${next}`),
        searching: false,
        searchErr: null,
        results: null,
        onSearch: () => said.push('searched'),
        ...search,
      }}
      onPick={(release) => said.push(`picked ${release.guid}`)}
    />,
  );
  return said;
}

afterEach(cleanup);

describe('the indexer search panel', () => {
  it('searches from the button and from the keyboard', async () => {
    const said = await panel();

    await press('manual.search');
    fireEvent.keyDown(screen.getByLabelText('manual.search', { selector: 'input' }), {
      key: 'Enter',
    });

    expect(said).toEqual(['searched', 'searched']);
  });

  it('waits for words to search', async () => {
    const said = await panel({ query: '  ' });

    await press('manual.search');

    expect(said).toEqual([]);
  });

  it('says what an indexer answered instead of results', async () => {
    await panel({ searchErr: 'YTS: 403' });

    expect(screen.getByText('YTS: 403')).toBeTruthy();
  });

  it('says there is nothing only once a search came back empty', async () => {
    await panel({ results: [] });

    expect(screen.getByText('manual.noResults')).toBeTruthy();
  });

  it('says nothing before the first search', async () => {
    await panel();

    expect(screen.queryByText('manual.noResults')).toBeNull();
  });

  it('draws the facts a release came with, and picks it', async () => {
    const said = await panel({
      results: [
        aRelease({
          resolution: '1080p',
          codec: 'x265',
          sizeBytes: 1024 ** 3,
          seeders: 12,
          detailsUrl: 'https://yts.test/dune',
        }),
      ],
    });

    await press(aRelease().title);

    expect(screen.getByText('YTS · protocol.torrent')).toBeTruthy();
    expect(screen.getByText('1080p')).toBeTruthy();
    expect(screen.getByText('x265')).toBeTruthy();
    expect(screen.getByText('format.size.gigabytes {"size":"1.0"}')).toBeTruthy();
    expect(screen.getByText('requests.seedersN {"n":"12"}')).toBeTruthy();
    expect(screen.getByText('· downloads.hasTrackerPage')).toBeTruthy();
    expect(said).toEqual(['picked g1']);
  });

  it('leaves out the facts a release came without', async () => {
    await panel({ results: [aRelease({ indexerName: '' })] });

    expect(screen.getByText('protocol.torrent')).toBeTruthy();
    expect(screen.queryByText(/format.size/)).toBeNull();
    expect(screen.queryByText(/requests.seedersN/)).toBeNull();
    expect(screen.queryByText(/downloads.hasTrackerPage/)).toBeNull();
  });

  it('counts no seeder rather than leaving the count out', async () => {
    await panel({ results: [aRelease({ seeders: 0, sizeBytes: 0 })] });

    expect(screen.getByText('requests.seedersN {"n":"0"}')).toBeTruthy();
    expect(screen.getByText(/format.size.bytes/)).toBeTruthy();
  });
});
