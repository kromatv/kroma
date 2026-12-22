// @vitest-environment jsdom

import { rowHolding, windowWidth } from '@kromatv/ui/testing';
import { screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { serveCatalog, showInCatalog } from '#web/features/catalog/catalog-stage.fixture';
import {
  SavedTitlesBar,
  type SavedTitlesBarProps,
} from '#web/features/catalog/saved/saved-titles-bar.component';
import { press } from '#web/shared/lib/providers/page-stage.fixture';

const onTab = vi.fn();
const onFilter = vi.fn();
const onSort = vi.fn();

beforeEach(() => {
  serveCatalog();
});

afterEach(() => {
  [onTab, onFilter, onSort].forEach((picked) => picked.mockReset());
  windowWidth(0);
});

const show = (over: Partial<SavedTitlesBarProps> = {}) =>
  showInCatalog(
    <section data-testid="bar">
      <SavedTitlesBar
        tab="toWatch"
        onTab={onTab}
        facets={{ total: 5, movies: 3, shows: 2, unavailable: 1 }}
        filter={{ kind: 'all', unavailableOnly: false }}
        onFilter={onFilter}
        sort="recent"
        onSort={onSort}
        {...over}
      />
    </section>,
  );

const chips = () => screen.queryAllByRole('button').map((chip) => chip.textContent);

describe('SavedTitlesBar', () => {
  it('moves to another list', async () => {
    await show();

    await press('Watched', 'radio');

    expect(onTab).toHaveBeenCalledWith('watched');
  });

  it('offers each kind of title with how many the list holds', async () => {
    await show();

    expect(chips()).toEqual(['All', 'Movies3', 'Series2', 'Not available1']);
  });

  it.each([
    ['All', 'all'],
    [/Movies/, 'movie'],
    [/Series/, 'show'],
  ])('keeps the rest of the filter when %s is picked', async (chip, kind) => {
    await show({ filter: { kind: 'movie', unavailableOnly: true } });

    await press(chip);

    expect(onFilter).toHaveBeenCalledWith({ kind, unavailableOnly: true });
  });

  it('offers no kind when the list holds only one', async () => {
    await show({ facets: { total: 3, movies: 3, shows: 0, unavailable: 0 } });

    expect(chips()).toEqual([]);
  });

  it('still offers the kinds that let a picked one go', async () => {
    await show({
      facets: { total: 3, movies: 3, shows: 0, unavailable: 0 },
      filter: { kind: 'show', unavailableOnly: false },
    });

    expect(chips()).toEqual(['All', 'Movies3', 'Series0']);
  });

  it('narrows the list to what the library misses, and back', async () => {
    await show();
    await press(/Not available/);
    const narrowed = onFilter.mock.lastCall;
    await show({ filter: { kind: 'all', unavailableOnly: true } });

    await press(/Not available/);

    expect([narrowed, onFilter.mock.lastCall]).toEqual([
      [{ kind: 'all', unavailableOnly: true }],
      [{ kind: 'all', unavailableOnly: false }],
    ]);
  });

  it('sorts the list, and offers no sort for an empty one', async () => {
    await show();
    await press(/Sort by/, 'combobox');
    await press(/Rating/, 'option');
    const picked = onSort.mock.lastCall;
    windowWidth(1440);

    await show({ facets: { total: 0, movies: 0, shows: 0, unavailable: 0 } });

    expect(picked).toEqual(['rating']);
    expect(screen.getAllByRole('combobox')).toHaveLength(1);
  });

  it.each([
    [390, 'under'],
    [1440, 'beside'],
  ])('at %d px sets the filters %s the lists', async (width, where) => {
    windowWidth(width);

    await show();

    const lists = screen.getByRole('radiogroup');
    const filters = screen.getByRole('button', { name: 'All' });
    expect(screen.getByTestId('bar').contains(rowHolding(lists, 'All'))).toBe(where === 'beside');
    expect(lists.compareDocumentPosition(filters)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });
});
