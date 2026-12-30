import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { TitleFilter } from '#mobile/lib/home-filter';

const push = vi.hoisted(() => vi.fn());

const GenreDoorChip = ({
  kind,
  onPick,
}: Readonly<{ kind: TitleFilter; onPick: (slug: string) => void }>) => (
  <button type="button" data-kind={kind} onClick={() => onPick('science-fiction')}>
    nav.genres
  </button>
);

vi.mock('expo-router', () => ({ useRouter: () => ({ push }) }));
vi.mock('expo-haptics', () => ({ selectionAsync: () => Promise.resolve() }));
vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));
vi.mock('#mobile/components/genre-chip.component', () => ({ GenreDoorChip }));

const { HomeFilterChips } = await import('./home-filter-chips.component');

function chips(filter: TitleFilter) {
  const onFilter = vi.fn();
  render(<HomeFilterChips variant="outline" filter={filter} onFilter={onFilter} />);
  return onFilter;
}

const shown = () =>
  screen.getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent);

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

  it.each<[TitleFilter, object]>([
    [null, { name: '878' }],
    ['movie', { name: '878', kind: 'movie' }],
    ['show', { name: '878', kind: 'show' }],
  ])('leads to a genre and keeps the filter in force, %s', (filter, params) => {
    chips(filter);

    fireEvent.click(screen.getByText('nav.genres'));

    expect(push).toHaveBeenCalledExactlyOnceWith({ pathname: '/genre/[name]', params });
  });

  it.each<TitleFilter>([null, 'movie', 'show'])('counts the genres of %s alone', (filter) => {
    chips(filter);

    expect(screen.getByText('nav.genres').getAttribute('data-kind')).toBe(filter);
  });
});
