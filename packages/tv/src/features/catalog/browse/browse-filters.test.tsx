import { LibraryId } from '@kromatv/client/media';
import type { LanguageFilterControl, LibraryFilterControl } from '@kromatv/core';
import { typeSpec } from '@kromatv/ui/kit';
import { declared, windowWidth } from '@kromatv/ui/testing';
import { screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BrowseFilters,
  type BrowseFiltersProps,
} from '#tv/features/catalog/browse/browse-filters.component';
import { mediaCard, metadata } from '#tv/shared/media.fixtures';
import {
  catalogClient,
  focused,
  openCatalog,
  pick,
  walk,
} from '#tv/features/catalog/catalog-stage.fixture';

const film = (id: string, genres: string[], backdropUrl?: string) =>
  mediaCard({ id, title: id, metadata: metadata({ genres, backdropUrl }) });

const FILMS = [film('Alien', ['Horror']), film('It', ['Horror']), film('Airplane!', ['Comedy'])];
const FRENCH: LanguageFilterControl = {
  stream: 'subtitles',
  languages: [{ code: 'fr', count: 2 }],
  value: 'fr',
  onValueChange: () => undefined,
};

const ONE_LIBRARY: LibraryFilterControl = {
  shelves: [],
  value: undefined,
  onValueChange: () => undefined,
};
const LIBRARIES: LibraryFilterControl = {
  ...ONE_LIBRARY,
  shelves: ['Films', 'Kids'].map((name) => ({
    id: LibraryId.parse(name),
    name,
    titles: [FILMS[0]],
  })),
};

const onGenre = vi.fn();
const onSort = vi.fn();

function open(section: Partial<BrowseFiltersProps> = {}, client = catalogClient()) {
  const Strip = () => (
    <BrowseFilters
      sort="added"
      onSort={onSort}
      titles={FILMS}
      genre="horror"
      onGenre={onGenre}
      library={ONE_LIBRARY}
      languages={[]}
      {...section}
    />
  );
  return openCatalog({ screens: { home: Strip }, client }, (nav) => nav.go('home'));
}

const tiles = () =>
  within(screen.getByRole('dialog'))
    .getAllByRole('button')
    .map((tile) => tile.textContent);

beforeEach(() => windowWidth(1920));

describe('the browse filters', () => {
  it('are written at the size of the other chips of a television', async () => {
    await open({ languages: [FRENCH] });

    const sizes = ['Recently added', 'French', 'Horror'].map((label) =>
      declared(screen.getByText(label), 'font-size'),
    );

    expect(new Set(sizes)).toEqual(new Set([`${typeSpec.metaTv.size}px`]));
  });

  it('show which order and which genre are picked', async () => {
    await open();

    const pressed = screen.getAllByRole('button', { pressed: true });

    expect(pressed.map((chip) => chip.getAttribute('aria-label'))).toEqual([
      'Horror',
      'Recently added',
    ]);
  });

  it('are picked with a press', async () => {
    await open();

    await pick('Title (A-Z)');

    expect(onSort).toHaveBeenCalledWith('title');
  });

  it('stop the remote on every chip in turn: libraries, genres, orders, languages', async () => {
    await open({ library: LIBRARIES, languages: [FRENCH] });

    const walked = await walk(Array.from({ length: 7 }, () => 'ArrowRight'));

    expect(walked).toEqual([
      'Library',
      'Horror',
      'Recently added',
      'Release date',
      'Title (A-Z)',
      'Rating',
      'French',
    ]);
  });

  it('open every genre of the section, with how many titles each holds', async () => {
    await open({ genre: undefined });

    await pick('Genres');

    expect(tiles()).toEqual(['All3 titles', 'Comedy1 title', 'Horror2 titles']);
    expect(focused()).toBe('All, 3 titles');
  });

  it.each([
    ['Comedy, 1 title', 'comedy'],
    ['All, 3 titles', undefined],
  ])('narrow the section to %s and close', async (tile, slug) => {
    await open();
    await pick('Horror');

    await pick(tile);

    expect(onGenre).toHaveBeenLastCalledWith(slug);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('put behind a genre the picture of one of its titles', async () => {
    const pictured = film('Us', ['Horror'], '/art/us.webp');
    const backdropFor = vi.fn(() => '/art/us.webp');
    await open(
      { titles: [...FILMS, pictured] },
      catalogClient({ media: { artwork: { backdropFor } } }),
    );

    await pick('Horror');

    expect(backdropFor).toHaveBeenCalledWith(pictured, expect.any(Number));
  });

  it('offer no genre where the section names none', async () => {
    await open({ titles: [film('Tape', [])], genre: undefined });

    expect(screen.queryByText('Genres')).toBeNull();
    expect(screen.getByText('Recently added')).toBeTruthy();
  });
});
