// @vitest-environment jsdom

import { AdminHostProvider, ModuleScope } from '@kromatv/module-sdk';
import { createInputTestHost, onScreen, rowHolding, windowWidth } from '@kromatv/ui/testing';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { IDLE } from './download.fixture';
import { aClient, anExternalClient } from './download-client.fixture';
import { DownloadFilters } from './downloads-filters.component';
import type { DownloadQuery } from './schemas';

const inputHost = createInputTestHost();

afterEach(() => {
  cleanup();
  inputHost.clearPressGuard();
  windowWidth(0);
});

const STATS = { ...IDLE, byStatus: { downloading: 2, seeding: 1, completed: 7 } };

const onSearchChange = vi.fn();

function bar(query: DownloadQuery, { clients = [aClient()], search = '' } = {}): DownloadQuery[] {
  const asked: DownloadQuery[] = [];
  inputHost.render(
    onScreen(
      <AdminHostProvider value={{ client: {}, user: null, apiBase: '' } as never}>
        <ModuleScope id="tv.kroma.torrents">
          <DownloadFilters
            query={query}
            onQueryChange={(next) => asked.push(next)}
            stats={STATS}
            clients={clients}
            search={search}
            onSearchChange={onSearchChange}
          />
        </ModuleScope>
      </AdminHostProvider>,
    ),
  );
  inputHost.clearPressGuard();
  return asked;
}

function openFilter(name: string): void {
  fireEvent.click(screen.getByLabelText(new RegExp(`^${name}`)));
  inputHost.clearPressGuard();
}

const pick = (name: string) => fireEvent.click(screen.getByRole('option', { name }));

describe('the downloads filter bar', () => {
  beforeEach(() => {
    windowWidth(1200);
  });

  it('asks for a status beside the ones already asked for', () => {
    const asked = bar({ page: 3, status: 'active' });

    openFilter('downloads.filterStatus');
    pick('downloads.group.done');

    expect(asked).toEqual([{ page: 1, status: 'active,done' }]);
  });

  it('asks for no status once the last one is let go', () => {
    const asked = bar({ page: 1, status: 'active' });

    openFilter('downloads.filterStatus');
    pick('downloads.group.active');

    expect(asked).toEqual([{ page: 1, status: undefined }]);
  });

  it('counts the downloads of each group of statuses', () => {
    bar({ page: 1 });

    openFilter('downloads.filterStatus');

    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
      'downloads.group.all',
      'downloads.group.active3',
      'downloads.group.done7',
      'downloads.group.failed0',
    ]);
  });

  it('goes back to the first page for another kind or another client', () => {
    const asked = bar({ page: 3 }, { clients: [aClient(), anExternalClient()] });

    openFilter('downloads.filterKind');
    pick('downloads.kind.season');
    openFilter('downloads.filterClient');
    pick('NAS');

    expect(asked).toEqual([
      { page: 1, kind: 'season' },
      { page: 1, clientId: 'qb' },
    ]);
  });

  it('offers no choice of client while there is one', () => {
    bar({ page: 1 });

    expect(screen.queryByRole('combobox', { name: 'downloads.filterClient' })).toBeNull();
  });

  it.each([
    ['a filter', { status: 'active' }, ''],
    ['a search', {}, 'dune'],
  ])('clears %s and what else narrows the queue', (_, query, search) => {
    const asked = bar({ page: 3, ...query }, { search });

    fireEvent.click(screen.getByLabelText('downloads.clearFilters'));

    expect(asked).toEqual([{ page: 1 }]);
    expect(onSearchChange).toHaveBeenCalledWith('');
  });

  it('has nothing to clear while nothing narrows the queue', () => {
    bar({ page: 1 }, { search: ' ' });

    expect(screen.queryByLabelText('downloads.clearFilters')).toBeNull();
  });

  it('drops the whole filter when the row for everything is picked', () => {
    const asked = bar({ page: 1, status: 'active,done' });

    openFilter('downloads.filterStatus');
    pick('downloads.group.all');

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

  it('closes the sheet from its own button', async () => {
    bar({ page: 1 });
    fireEvent.click(screen.getByLabelText('downloads.filters'));
    inputHost.clearPressGuard();

    fireEvent.click(await screen.findByText('Close'));

    await waitFor(() => expect(screen.queryAllByRole('combobox')).toHaveLength(0));
  });
});
