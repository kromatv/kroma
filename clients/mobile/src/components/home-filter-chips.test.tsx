// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { type Ref, useImperativeHandle, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SheetHandle } from '#mobile/components/ui';
import type { TitleFilter } from '#mobile/lib/home-filter';

const push = vi.hoisted(() => vi.fn());

function Picker({
  ref,
  onPick,
}: Readonly<{ ref: Ref<SheetHandle>; onPick: (slug: string) => void }>) {
  const [open, setOpen] = useState(false);
  useImperativeHandle(ref, () => ({
    present: () => setOpen(true),
    dismiss: () => setOpen(false),
  }));
  return open ? (
    <button type="button" onClick={() => onPick('science-fiction')}>
      genre tile
    </button>
  ) : null;
}

vi.mock('expo-router', () => ({ useRouter: () => ({ push }) }));
vi.mock('expo-haptics', () => ({ selectionAsync: () => Promise.resolve() }));
vi.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));
vi.mock('#mobile/components/genre-picker-sheet.component', () => ({ GenrePickerSheet: Picker }));

const { HomeFilterChips } = await import('./home-filter-chips.component');

function chips(filter: TitleFilter) {
  const onFilter = vi.fn();
  render(<HomeFilterChips filter={filter} onFilter={onFilter} />);
  return onFilter;
}

const shown = () =>
  screen.getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent);

afterEach(() => {
  cleanup();
  push.mockClear();
});

describe('the chips over the home page', () => {
  it('offers films, series and genres while nothing is filtered', () => {
    chips(null);

    expect(shown()).toEqual(['nav.films', 'nav.series', 'nav.genres']);
  });

  it.each<[TitleFilter, string]>([
    ['movie', 'nav.films'],
    ['show', 'nav.series'],
  ])('keeps only the filter in force, %s, beside its way out', (filter, label) => {
    chips(filter);

    expect(shown()).toEqual(['content.clearFilter', label, 'nav.genres']);
    expect(screen.getByRole('button', { name: label }).getAttribute('aria-pressed')).toBe('true');
  });

  it.each<[string, TitleFilter]>([
    ['nav.films', 'movie'],
    ['nav.series', 'show'],
  ])('narrows the page from %s', (label, filter) => {
    const onFilter = chips(null);

    fireEvent.click(screen.getByText(label));

    expect(onFilter).toHaveBeenCalledExactlyOnceWith(filter);
  });

  it.each<[TitleFilter, string]>([
    ['movie', 'nav.films'],
    ['show', 'nav.series'],
    ['movie', 'content.clearFilter'],
  ])('shows everything again from %s when %s is pressed', (filter, label) => {
    const onFilter = chips(filter);

    fireEvent.click(screen.getByRole('button', { name: label }));

    expect(onFilter).toHaveBeenCalledExactlyOnceWith(null);
  });

  it('opens the genres, then the page of the one picked, the picker gone', () => {
    chips(null);

    fireEvent.click(screen.getByText('nav.genres'));
    fireEvent.click(screen.getByText('genre tile'));

    expect(push).toHaveBeenCalledExactlyOnceWith('/genre/878');
    expect(screen.queryByText('genre tile')).toBeNull();
  });
});
