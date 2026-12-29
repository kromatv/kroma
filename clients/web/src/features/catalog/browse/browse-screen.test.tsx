import { LibraryId } from '@kromatv/client/media';
import { color } from '@kromatv/ui/kit';
import { declared, windowWidth } from '@kromatv/ui/testing';
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BrowseScreen } from '#web/features/catalog/browse/browse-screen.component';
import type { BrowseSearch } from '#web/features/catalog/browse/browse-search';
import { filmShelves } from '#web/features/catalog/browse/browse-shelves';
import { filmsIn } from '#web/features/catalog/browse/browse-views';
import {
  filmCard,
  metadataOf,
  serveCatalog,
  showInCatalog,
} from '#web/features/catalog/catalog-stage.fixture';
import type { GridInsert } from '#web/features/catalog/use-grid-breaks.hook';
import type { MovieCardView } from '#web/shared/lib/connection/api';
import { press } from '#web/shared/lib/providers/page-stage.fixture';

const COLUMNS = 4;
const PITCH = 300;
const GRID_TOP = 400;
const BAR_HEIGHT = 60;

const ALPHABET = Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ', (letter) => filmCard(`${letter} film`));

const rated = (title: string, rating: number, genres: string[] = []): MovieCardView => ({
  ...filmCard(title, { metadata: metadataOf({ rating, genres }) }),
  backdrop: `/${title}.jpg`,
});

const spoken = (title: string, audio: string, subtitles: string) =>
  filmCard(title, { audioLanguages: [audio], subtitleLanguages: [subtitles] });

const onSearch = vi.fn<(next: BrowseSearch, opts?: { resetScroll?: boolean }) => void>();

function boxOf(this: HTMLElement): DOMRect {
  if (this.dataset.tilePitch) {
    return DOMRect.fromRect({ y: GRID_TOP - window.scrollY, height: PITCH * 7 });
  }
  return DOMRect.fromRect({ height: BAR_HEIGHT });
}

beforeEach(() => {
  serveCatalog();
  Element.prototype.scrollIntoView = vi.fn();
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(boxOf);
  windowWidth(1440);
});

afterEach(() => {
  Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
  onSearch.mockReset();
  scrolledTo(0);
});

function scrolledTo(top: number) {
  Object.defineProperty(window, 'scrollY', { configurable: true, value: top });
}

function Grid({ titles, inserts }: Readonly<{ titles: MovieCardView[]; inserts: GridInsert[] }>) {
  return (
    <ul data-tile-pitch={PITCH} data-tile-columns={COLUMNS} data-inserts={inserts.length}>
      {titles.map(({ id, title }) => (
        <li key={id}>{title}</li>
      ))}
    </ul>
  );
}

function Films({ films, start }: Readonly<{ films: MovieCardView[]; start: BrowseSearch }>) {
  const [search, setSearch] = useState(start);
  return (
    <BrowseScreen
      page="movies"
      items={films}
      viewOf={filmsIn}
      shelvesIn={filmShelves}
      search={search}
      onSearch={(next, opts) => {
        onSearch(next, opts);
        setSearch((held) => ({ ...held, ...next }));
      }}
      renderGrid={(view, inserts) => <Grid titles={view} inserts={inserts(COLUMNS)} />}
    />
  );
}

const browse = (films: MovieCardView[], start: BrowseSearch = {}) =>
  showInCatalog(<Films films={films} start={start} />);

const drawn = () => screen.getAllByRole('listitem').map((tile) => tile.textContent);

async function pick(select: RegExp, option: RegExp) {
  await press(select, 'combobox');
  await press(option, 'option');
}

const inLens = () =>
  screen
    .getAllByRole('button', { name: /^Jump to/ })
    .filter(
      ({ firstElementChild }) =>
        firstElementChild && declared(firstElementChild, 'color') === color('accentInk'),
    )
    .map((letter) => letter.textContent);

const credited = () =>
  screen.getAllByText(/^(Alien|Dune|Heat)$/).find((name) => !name.closest('li'))?.textContent;

function pinned(from: Element): Element {
  const { parentElement } = from;
  return parentElement && declared(from, 'position') !== 'sticky' ? pinned(parentElement) : from;
}

const clearOfTheEnd = () => {
  const bar = pinned(screen.getByRole('combobox', { name: /Sort by/ }));
  const credit = screen.getAllByText('Dune').find((name) => !name.closest('li'))?.parentElement;
  return [bar && declared(bar, 'padding-right'), credit && declared(credit, 'right')];
};

const landed = () => vi.mocked(window.scrollTo).mock.lastCall?.[0];

function wait(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

describe('BrowseScreen', () => {
  it('names the library and counts the titles it holds', async () => {
    await browse([filmCard('Alien'), filmCard('Dune')]);

    expect(screen.getByRole('heading', { name: 'Movies' })).toBeTruthy();
    expect(screen.getByText('Library')).toBeTruthy();
    expect(screen.getByText('2 movies')).toBeTruthy();
  });

  it('says a library is empty, with nothing to filter or count', async () => {
    await browse([]);

    expect(screen.getByText('No movies in the library yet.')).toBeTruthy();
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(screen.queryByText('0 movies')).toBeNull();
  });

  it('keeps the filters over a view that holds no title', async () => {
    await browse([filmCard('Alien')], { genre: 'western' });

    expect(screen.getByText('No results')).toBeTruthy();
    expect(screen.getByText('0 movies')).toBeTruthy();
    expect(screen.getByRole('combobox', { name: /Sort by/ })).toBeTruthy();
  });

  it('narrows the page to a genre and names it over the heading', async () => {
    await browse([filmCard('Alien'), rated('Heat', 8, ['Drama'])]);

    await press('Drama');

    expect(drawn()).toEqual(['Heat']);
    expect(screen.queryByText('Library')).toBeNull();
    expect(onSearch).toHaveBeenLastCalledWith({ genre: '18' }, undefined);
  });

  it('reorders the grid by the sort picked', async () => {
    await browse([rated('Alien', 6), rated('Dune', 9)]);

    await pick(/Sort by/, /Rating/);

    expect(drawn()).toEqual(['Dune', 'Alien']);
  });

  it.each([
    [/Audio language/, /French/, ['Amelie']],
    [/Subtitles/, /French/, ['Dune']],
  ])('keeps the titles whose %s is the one picked', async (select, language, kept) => {
    await browse([spoken('Amelie', 'fr', 'en'), spoken('Dune', 'en', 'fr')]);

    await pick(select, language);

    expect(drawn()).toEqual(kept);
  });

  it('offers no language when no title names one', async () => {
    await browse([filmCard('Alien')]);

    expect(screen.queryByRole('combobox', { name: 'Audio language' })).toBeNull();
    expect(screen.queryByRole('combobox', { name: 'Subtitles' })).toBeNull();
  });

  it('lays across the grid what the server picked for the page', async () => {
    const band = {
      id: 'b',
      title: 'x',
      layout: 'spotlight',
      items: [{ type: 'movie', item: ALPHABET[25] }],
    };
    serveCatalog({ 'GET /home/bands': [band] });

    await browse(ALPHABET, { sort: 'title' });

    await waitFor(() => expect(screen.getByRole('list').dataset.inserts).toBe('1'));
  });
});

const library = (id: string, name: string) => ({
  id: LibraryId.parse(id),
  name,
  kind: 'movies',
  path: `/${id}`,
  itemCount: 1,
});

const filters = () =>
  screen.getAllByRole('combobox').map((select) => select.getAttribute('aria-label'));

describe('the libraries of a browse page', () => {
  const FILMS = [
    { ...spoken('Alien', 'en', 'fr'), library: LibraryId.parse('films') },
    { ...rated('Up', 8, ['Comedy']), library: LibraryId.parse('kids') },
    { ...rated('Cars', 6, ['Family']), library: LibraryId.parse('kids') },
  ];

  async function browseNamed(start: BrowseSearch = {}) {
    await browse(FILMS, start);
    await screen.findByRole('combobox', { name: /^Library/ });
  }

  beforeEach(() => {
    serveCatalog({ 'GET /libraries': [library('films', 'Films'), library('kids', 'Kids')] });
  });

  it('are offered ahead of the other filters once the titles come from several', async () => {
    await browseNamed();

    expect(filters()[0]).toBe('Library');
  });

  it('are not offered when one library holds every title', async () => {
    const asked = serveCatalog({ 'GET /libraries': [library('kids', 'Kids')] });
    await browse(FILMS.slice(1));
    await waitFor(() => expect(asked).toHaveBeenCalledWith('GET /libraries', undefined));

    expect(filters()).not.toContain('Library');
  });

  it('narrow the page, its count, its genres and its languages to the one picked', async () => {
    await browseNamed();

    await pick(/^Library/, /Kids/);

    expect(drawn()).toEqual(['Cars', 'Up']);
    expect(screen.getByText('2 movies')).toBeTruthy();
    expect(screen.getByText('Comedy')).toBeTruthy();
    expect(filters()).not.toContain('Audio language');
  });

  it('start with no genre and no language, and keep the order', async () => {
    await browseNamed({ sort: 'title', genre: '35', audio: 'en' });

    await pick(/^Library/, /Kids/);

    expect(onSearch).toHaveBeenLastCalledWith(
      { library: 'kids', genre: undefined, audio: undefined, subtitles: undefined },
      undefined,
    );
    expect(drawn()).toEqual(['Cars', 'Up']);
  });

  it('are named over the heading, until a genre is', async () => {
    await browseNamed({ library: LibraryId.parse('kids') });
    const named = screen.getAllByText('Kids').length;

    await press('Comedy');

    expect(named).toBe(2);
    expect(screen.getAllByText('Kids')).toHaveLength(1);
    expect(drawn()).toEqual(['Up']);
  });

  it('show every title for one the server no longer has', async () => {
    await browseNamed({ library: LibraryId.parse('gone') });

    expect(drawn()).toHaveLength(3);
    expect(filters()[0]).toBe('Library');
  });
});

describe('the artwork over a browse page', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
  });

  it('is the best rated title’s, and moves on to the next one', async () => {
    await browse([rated('Alien', 6), { ...rated('Heat', 10), backdrop: null }, rated('Dune', 9)]);

    const first = credited();
    wait(8000);
    const second = credited();
    wait(8000);

    expect([first, second, credited()]).toEqual(['Dune', 'Alien', 'Dune']);
  });

  it('starts again from the best title of the genre picked', async () => {
    await browse([rated('Dune', 9), rated('Alien', 6), rated('Heat', 1, ['Drama'])]);
    wait(8000);

    await press('Drama');

    expect(credited()).toBe('Heat');
  });
});

describe('the letters beside a browse page', () => {
  it('are left out of a short view and of a phone', async () => {
    await browse(ALPHABET.slice(0, 23));
    const short = screen.queryByRole('navigation', { name: 'Jump to a letter' });
    windowWidth(0);

    expect(short).toBeNull();
    expect(screen.queryByRole('navigation', { name: 'Jump to a letter' })).toBeNull();
  });

  it('run over neither the bar nor the name of the artwork', async () => {
    await browse([rated('Dune', 9)]);
    const alone = clearOfTheEnd();
    cleanup();

    await browse([rated('Dune', 9), ...ALPHABET]);

    expect(alone).toEqual(['40px', '40px']);
    expect(clearOfTheEnd()).toEqual(['72px', '72px']);
  });

  it('scroll to the row a letter starts on, under the docked bar', async () => {
    await browse(ALPHABET, { sort: 'title' });

    await press('Jump to K');

    expect(landed()).toEqual({ top: GRID_TOP + 2 * PITCH - BAR_HEIGHT - 8 });
    expect(onSearch).not.toHaveBeenCalled();
  });

  it('put another order in title order first, and keep the scroll the router would reset', async () => {
    await browse([...ALPHABET].reverse(), { sort: 'rating' });

    await press('Jump to K');

    expect(onSearch).toHaveBeenCalledWith({ sort: 'title' }, { resetScroll: false });
    expect(drawn()[0]).toBe('A film');
    expect(landed()).toEqual({ top: GRID_TOP + 2 * PITCH - BAR_HEIGHT - 8 });
  });

  it('light up for the rows on screen, and follow the scroll', async () => {
    vi.stubGlobal('innerHeight', 900);
    vi.stubGlobal('requestAnimationFrame', (run: FrameRequestCallback) => {
      run(0);
      return 1;
    });
    await browse(ALPHABET, { sort: 'title' });

    const opened = inLens();
    scrolledTo(GRID_TOP + PITCH);
    act(() => {
      fireEvent.scroll(window);
    });

    expect(opened).toEqual(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']);
    expect(inLens()).toEqual(['E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P']);
  });
});
