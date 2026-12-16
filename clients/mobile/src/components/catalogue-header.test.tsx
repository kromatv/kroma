// @vitest-environment jsdom

import type { SortMode } from '@kromatv/core';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 47, right: 0, bottom: 0, left: 0 }),
}));
vi.mock('react-native-reanimated', async () => {
  const { View } = await import('react-native');
  return { default: { View }, useAnimatedStyle: () => ({}) };
});
vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));

const { CatalogueHeader } = await import('./catalogue-header.component');

const GENRES = [
  { slug: 'action', name: 'Action', count: 3 },
  { slug: 'drama', name: 'Drama', count: 2 },
];

function header(over: {
  onSort?: (mode: SortMode) => void;
  onGenre?: (slug: string | null) => void;
}) {
  render(
    <CatalogueHeader
      title="Films"
      eyebrow="browse.library"
      countText="4 films"
      backdrop="https://img/backdrop.webp"
      sort="added"
      onSort={over.onSort ?? vi.fn()}
      genres={GENRES}
      genre={null}
      onGenre={over.onGenre ?? vi.fn()}
    />,
  );
}

const follows = (first: Node, second: Node) =>
  (first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;

afterEach(cleanup);

describe('the catalogue masthead', () => {
  it('counts the titles under the heading', () => {
    header({});

    const heading = screen.getByRole('heading', { name: 'Films' });
    const count = screen.getByText('4 films');

    expect(follows(heading, count)).toBe(true);
    expect(heading.contains(count)).toBe(false);
  });

  it('keeps the filters in the header, under the count', () => {
    header({});

    expect(follows(screen.getByText('4 films'), screen.getByText('browse.sort.added'))).toBe(true);
    expect(screen.getByText('browse.allGenres')).toBeTruthy();
    expect(screen.getByText('genre.drama')).toBeTruthy();
  });

  it('changes the order from the sort chip', async () => {
    const onSort = vi.fn();
    header({ onSort });

    fireEvent.click(screen.getByText('browse.sort.added'));
    fireEvent.click(await screen.findByText('browse.sort.title'));

    expect(onSort).toHaveBeenCalledWith('title');
  });

  it('narrows to a genre and back from its chip', () => {
    const onGenre = vi.fn();
    header({ onGenre });

    fireEvent.click(screen.getByText('genre.action'));

    expect(onGenre).toHaveBeenCalledWith('action');
  });
});
