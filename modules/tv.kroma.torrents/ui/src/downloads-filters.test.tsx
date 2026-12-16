// @vitest-environment jsdom

import { AdminHostProvider, ModuleScope } from '@kromatv/module-sdk';
import { createInputTestHost, onScreen, rowHolding, windowWidth } from '@kromatv/ui/testing';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DownloadFilters } from './downloads-filters.component';
import type { DownloadQuery, DownloadStatsView } from './schemas';

const inputHost = createInputTestHost();

afterEach(() => {
  cleanup();
  inputHost.clearPressGuard();
  windowWidth(0);
});

const STATS: DownloadStatsView = {
  downBps: 0,
  upBps: 0,
  peers: 0,
  active: 0,
  byStatus: { downloading: 2, completed: 7 },
  totalDownloadedBytes: 0,
  totalUploadedBytes: 0,
  history: [],
};

function bar(query: DownloadQuery): DownloadQuery[] {
  const asked: DownloadQuery[] = [];
  inputHost.render(
    onScreen(
      <AdminHostProvider value={{ client: {}, user: null, apiBase: '' } as never}>
        <ModuleScope id="tv.kroma.torrents">
          <DownloadFilters
            query={query}
            onQueryChange={(next) => asked.push(next)}
            stats={STATS}
            clients={[]}
            search=""
            onSearchChange={() => undefined}
          />
        </ModuleScope>
      </AdminHostProvider>,
    ),
  );
  inputHost.clearPressGuard();
  return asked;
}

function openStatus(): void {
  fireEvent.click(screen.getAllByRole('combobox')[0] as HTMLElement);
  inputHost.clearPressGuard();
}

describe('the downloads filter bar', () => {
  beforeEach(() => {
    windowWidth(1200);
  });

  it('asks for a status beside the ones already asked for', () => {
    const asked = bar({ page: 3, status: 'active' });

    openStatus();
    fireEvent.click(screen.getAllByRole('option')[2] as HTMLElement);

    expect(asked).toEqual([{ page: 1, status: 'active,done' }]);
  });

  it('drops the whole filter when the row for everything is picked', () => {
    const asked = bar({ page: 1, status: 'active,done' });

    openStatus();
    fireEvent.click(screen.getAllByRole('option')[0] as HTMLElement);

    expect(asked).toEqual([{ page: 1, status: undefined }]);
  });
});

describe('the downloads filter bar on a phone', () => {
  beforeEach(() => {
    windowWidth(390);
  });

  it('keeps the search beside one button for the filters', () => {
    bar({ page: 1 });

    const search = screen.getByText('downloads.searchPlaceholder');

    expect(rowHolding(search, 'downloads.filters')).not.toBeNull();
    expect(screen.queryAllByRole('combobox')).toHaveLength(0);
  });

  it('counts the filters in use on its button', () => {
    bar({ page: 1, status: 'active', kind: 'movie' });

    expect(screen.getByLabelText('downloads.filtersOn')).toBeTruthy();
  });

  it('opens the filters in a sheet, each under its name', async () => {
    bar({ page: 1 });

    fireEvent.click(screen.getByLabelText('downloads.filters'));
    inputHost.clearPressGuard();

    expect(await screen.findAllByRole('combobox')).toHaveLength(2);
    expect(screen.getAllByText('downloads.filterKind').length).toBeGreaterThan(0);
  });

  it('clears the filters from the sheet and keeps the search', async () => {
    const asked = bar({ page: 2, status: 'active', q: 'dune' });

    fireEvent.click(screen.getByLabelText('downloads.filtersOn'));
    inputHost.clearPressGuard();
    fireEvent.click(await screen.findByLabelText('downloads.clearFilters'));

    expect(asked).toEqual([{ page: 1, q: 'dune' }]);
  });
});
