// @vitest-environment jsdom

import { typeSpec } from '@kromatv/ui/kit';
import { declared } from '@kromatv/ui/testing';
import { cleanup, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BrowseFilters } from '#tv/features/catalog/browse/browse-filters.component';
import type { LanguageChipProps } from '#tv/features/catalog/browse/language-chip.component';
import { openCatalog, pick, walk } from '#tv/features/catalog/catalog-stage.fixture';

const GENRES = [
  { slug: 'horror', name: 'Horror', count: 144 },
  { slug: 'comedy', name: 'Comedy', count: 12 },
];
const FRENCH: LanguageChipProps = {
  stream: 'subtitles',
  languages: [{ code: 'fr', count: 2 }],
  value: 'fr',
  onValueChange: () => undefined,
};

const onGenre = vi.fn();
const onSort = vi.fn();

const open = (languages: readonly LanguageChipProps[] = [], genres = GENRES) => {
  const Strip = () => (
    <BrowseFilters
      sort="added"
      onSort={onSort}
      genres={genres}
      genre="horror"
      onGenre={onGenre}
      languages={languages}
    />
  );
  return openCatalog({ screens: { home: Strip } }, (nav) => nav.go('home'));
};

beforeEach(() => {
  sessionStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('the browse filters', () => {
  it('say how many titles a genre holds, so an empty one is visible before you enter it', async () => {
    await open();

    expect(screen.getByText('144')).toBeTruthy();
    expect(screen.getByText('12')).toBeTruthy();
  });

  it('are written at the size of the other chips of a television', async () => {
    await open([FRENCH]);

    const sizes = ['Recently added', 'French', 'Horror'].map((label) =>
      declared(screen.getByText(label), 'font-size'),
    );

    expect(new Set(sizes)).toEqual(new Set([`${typeSpec.metaTv.size}px`]));
  });

  it('show which order and which genre are picked', async () => {
    await open();

    const pressed = screen.getAllByRole('button', { pressed: true });

    expect(pressed.map((chip) => chip.getAttribute('aria-label'))).toEqual([
      'Recently added',
      expect.stringContaining('Horror'),
    ]);
  });

  it('are picked with a press', async () => {
    await open();

    await pick(/Comedy/);
    await pick('Title (A-Z)');

    expect(onGenre).toHaveBeenCalledWith('comedy');
    expect(onSort).toHaveBeenCalledWith('title');
  });

  it('stop the remote on every chip in turn: orders, languages, genres', async () => {
    await open([FRENCH]);

    const walked = await walk(Array.from({ length: 8 }, () => 'ArrowRight'));

    expect(walked).toEqual([
      'Recently added',
      'Release date',
      'Title (A-Z)',
      'Rating',
      'French',
      'All',
      expect.stringContaining('Horror'),
      expect.stringContaining('Comedy'),
    ]);
  });

  it('draw every genre of a long list at once', async () => {
    const genres = Array.from({ length: 20 }, (_, at) => ({
      slug: `genre-${at}`,
      name: `Genre ${at}`,
      count: 1,
    }));

    await open([], genres);

    expect(screen.getByText('Genre 19')).toBeTruthy();
  });

  it('offer no genre where the section names none', async () => {
    await open([], []);

    expect(screen.queryByText('All')).toBeNull();
    expect(screen.getByText('Recently added')).toBeTruthy();
  });
});
