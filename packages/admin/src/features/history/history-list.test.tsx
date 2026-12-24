// @vitest-environment jsdom

import type { PlayEntry } from '@kromatv/client/admin';
import { ItemId, ShowId } from '@kromatv/client/media';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import {
  type HistoryColumn,
  HISTORY_COLUMNS,
  ITEM_HISTORY_COLUMNS,
} from '#admin/features/history/history-columns';
import { HistoryList } from '#admin/features/history/history-list.component';
import { ConsoleStage } from '#admin/shared/platform/console.fixture';

afterEach(cleanup);

const EPISODE = {
  kind: 'episode',
  title: 'Chikhai Bardo',
  showTitle: 'Severance',
  showId: ShowId.parse('sev'),
  season: 2,
  episode: 7,
};

const play = (fields: Partial<PlayEntry> = {}): PlayEntry => ({
  id: 'p1',
  username: 'lea',
  inCatalog: true,
  kind: 'movie',
  title: 'Goodfellas',
  itemId: ItemId.parse('goodfellas'),
  device: 'iPhone',
  startedAt: 0,
  endedAt: 1_700_000_000,
  watchedMs: 3_000_000,
  ...fields,
});

interface Asked {
  columns?: readonly HistoryColumn[];
  loaded?: boolean;
}

function list(
  plays: readonly PlayEntry[],
  { columns = HISTORY_COLUMNS, loaded = true }: Asked = {},
) {
  render(
    <ConsoleStage>
      <HistoryList columns={columns} plays={plays} emptyKey="admin.noHistory" loaded={loaded} />
    </ConsoleStage>,
  );
}

describe('the plays on a phone', () => {
  it('lead with the title, then who watched it, where and when', () => {
    list([play()]);

    expect(screen.getByText('Goodfellas')).toBeTruthy();
    expect(screen.getByText(/^lea · iPhone · .*2023/)).toBeTruthy();
    expect(screen.getByText('50 min')).toBeTruthy();
  });

  it('name the series, then the episode', () => {
    list([play(EPISODE)]);

    expect(screen.getByText('Severance')).toBeTruthy();
    expect(screen.getByText('S2E7 · Chikhai Bardo')).toBeTruthy();
  });

  it('open the title from the whole row', () => {
    list([play(), play({ ...EPISODE, id: 'p2' })]);

    const links = screen.getAllByRole('link').map((row) => row.getAttribute('href'));
    expect(links).toEqual(['/movies/goodfellas', '/shows/sev']);
  });

  it('lead nowhere once the title has left the catalog', () => {
    list([play({ inCatalog: false })]);

    expect(screen.getByText('Goodfellas')).toBeTruthy();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('name the server an import took them from', () => {
    list([play({ importedFrom: { importer: 'tv.kroma.jellyfin', name: 'Home NAS' } })]);

    expect(screen.getByText(/^lea · From Home NAS · /)).toBeTruthy();
  });

  it('lead with the person where every play is of one title', () => {
    list([play()], { columns: ITEM_HISTORY_COLUMNS });

    expect(screen.getByText('lea')).toBeTruthy();
    expect(screen.queryByText('Goodfellas')).toBeNull();
    expect(screen.getByText(/^iPhone · /)).toBeTruthy();
  });

  it('say so when there is none, once the log has answered', () => {
    list([], { loaded: false });
    expect(screen.queryByText('No playback history yet.')).toBeNull();
    cleanup();

    list([]);

    expect(screen.getByText('No playback history yet.')).toBeTruthy();
  });
});
