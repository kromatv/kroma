import { LibraryId, type MediaCard, type ShowCard } from '@kromatv/client/media';
import type { LetterRange } from '@kromatv/ui/kit';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PhoneTitleMenuProps } from '#mobile/components/title-menu/title-menu-props';
import { filmCard, seriesCard } from '#mobile/lib/offline/catalogue.fixture';
import type { Lookup } from '#mobile/lib/offline/answer';

interface RailProps {
  available: ReadonlySet<string>;
  range?: LetterRange;
  onJump: (letter: string) => void;
}

const recheck = vi.hoisted(() => vi.fn());
const railDrawn = vi.hoisted(() => vi.fn());

vi.mock('@shopify/flash-list', async () => (await import('./flash-list.fixture')).flashListStub);
vi.mock('@kromatv/app', () => ({
  RAIL_RESERVE: 40,
  headShade: () => () => 'linear-gradient(180deg, #000 0%, transparent 100%)',
  posterWidth: () => 120,
  AlphabetRail: ({ available, range, onJump }: Readonly<RailProps>) => {
    railDrawn();
    return (
      <nav data-range={range && `${range.first}-${range.last}`}>
        {[...available].map((letter) => (
          <button key={letter} type="button" onClick={() => onJump(letter)}>
            {letter}
          </button>
        ))}
      </nav>
    );
  },
}));
vi.mock('#mobile/components/title-menu/title-menu.component', () => ({
  TitleMenu: ({ children }: Readonly<PhoneTitleMenuProps>) => children(undefined),
}));
vi.mock(
  'expo-router',
  async () => (await import('#mobile/screens/title-screen.fixture')).routerStub,
);
vi.mock(
  '#mobile/lib/i18n',
  async () => (await import('#mobile/screens/title-screen.fixture')).i18nStub,
);
vi.mock(
  '#mobile/lib/session',
  async () => (await import('#mobile/screens/title-screen.fixture')).sessionStub,
);
vi.mock('#mobile/lib/offline/offline', () => ({
  useServerReachable: () => true,
  useRecheckServer: () => recheck,
}));

const { CatalogueScreen } = await import('./catalogue-screen.component');
const { list, pullList, scrollList, sizeList } = await import('./flash-list.fixture');
const { openPage, phone, resetPhone } = await import('#mobile/screens/title-screen.fixture');

const metadataOf = (over: object) => ({
  provider: 'tmdb',
  tmdbId: 1,
  title: null,
  overview: null,
  genres: [],
  tmdbUrl: 'https://www.themoviedb.org/movie/1',
  ...over,
});

const film = (id: string, title: string, metadata: object = {}): MediaCard =>
  Object.assign(filmCard(id, title), { metadata: metadataOf(metadata) });

const lookup = (over: Partial<Lookup> = {}): Lookup => ({
  data: undefined,
  isError: false,
  error: null,
  fetchStatus: 'fetching',
  refetch: vi.fn(async () => undefined),
  ...over,
});

function windowOf(size: { width: number; height: number } | null) {
  if (size) {
    Object.defineProperty(document.documentElement, 'clientWidth', {
      configurable: true,
      value: size.width,
    });
    Object.defineProperty(document.documentElement, 'clientHeight', {
      configurable: true,
      value: size.height,
    });
  } else {
    Reflect.deleteProperty(document.documentElement, 'clientWidth');
    Reflect.deleteProperty(document.documentElement, 'clientHeight');
  }
  act(() => {
    window.dispatchEvent(new Event('resize'));
  });
}

function films(entries: MediaCard[] | undefined, asked = lookup()) {
  openPage(<CatalogueScreen title="Films" kind="movie" entries={entries} lookup={asked} />);
  if (entries) {
    sizeList({ width: 390, height: 800 });
  }
}

const ALPHABET = Array.from({ length: 26 }, (_, i) => String.fromCodePoint(65 + i));
const alphabet = () =>
  ALPHABET.map((letter, day) =>
    Object.assign(film(`m${letter}`, `${letter} film`), {
      addedAt: `2026-01-${String(day + 1).padStart(2, '0')}T00:00:00Z`,
    }),
  );

const manyFilms = (letter: string, count: number, genres: string[] = []) =>
  Array.from({ length: count }, (_, at) =>
    film(`m${letter}${at}`, `${letter} ${at} film`, { genres }),
  );

function narrowTo(genre: string) {
  fireEvent.click(screen.getByText('nav.genres'));
  fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${genre}, `) }));
}

const rail = () => screen.queryByRole('navigation');

const posters = () => screen.getAllByText(/film$/).map((poster) => poster.textContent);

beforeEach(() => windowOf({ width: 390, height: 844 }));

afterEach(() => {
  resetPhone();
  list.scrolledTo.length = 0;
  windowOf(null);
});

describe('a catalogue tab', () => {
  it('waits for its titles', () => {
    films(undefined);

    expect(screen.getByText('common.loading')).toBeTruthy();
    expect(screen.queryByRole('heading')).toBeNull();
  });

  it('counts its films over their posters, under the names on the cards', () => {
    films([film('m1', 'scan.2021.mkv', { title: 'Dune film' }), film('m2', 'Heat film')]);

    expect(screen.getByRole('heading').textContent).toBe('Films');
    expect(screen.getByText('browse.count.movies 2')).toBeTruthy();
    expect(posters()).toEqual(expect.arrayContaining(['Dune film', 'Heat film']));
  });

  it('counts series as series, and opens them as such', () => {
    const shows: ShowCard[] = [seriesCard('s1', 'Dark')];
    openPage(<CatalogueScreen title="Series" kind="show" entries={shows} lookup={lookup()} />);
    sizeList({ width: 390, height: 800 });

    fireEvent.click(screen.getByText('Dark'));

    expect(screen.getByText('browse.count.series 1')).toBeTruthy();
    expect(phone.router.push).toHaveBeenCalledExactlyOnceWith('/show/s1');
  });

  it('says so when it holds nothing', () => {
    films([]);

    expect(screen.getByText('search.noResults')).toBeTruthy();
  });

  it('marks the films already watched', async () => {
    phone.answers['/watched'] = ['m1'];

    films([film('m1', 'Dune film'), film('m2', 'Heat film')]);

    expect(await screen.findAllByLabelText('Watched')).toHaveLength(1);
  });

  it('asks the server again on a pull', () => {
    const refetch = vi.fn(async () => undefined);
    films([film('m1', 'Dune film')], lookup({ refetch }));

    pullList();

    expect(recheck).toHaveBeenCalledOnce();
    expect(refetch).toHaveBeenCalledOnce();
  });

  it('shows the art of its best rated title', () => {
    films([
      film('m1', 'Dune film', { rating: 7, backdropUrl: '/art/dune.webp' }),
      film('m2', 'Heat film', { rating: 9, backdropUrl: '/art/heat.webp' }),
      film('m3', 'Tár film', { rating: 9.5 }),
      film('m4', 'Up film', { backdropUrl: '/art/up.webp' }),
    ]);

    expect(document.body.innerHTML).toContain('/art/heat.webp');
    expect(document.body.innerHTML).not.toContain('/art/dune.webp');
  });
});

describe('the art over a catalogue', () => {
  it('stays the same between titles rated alike, whatever their order', async () => {
    films([
      film('m1', 'Heat film', { rating: 8, backdropUrl: '/art/heat.webp' }),
      film('m2', 'Dune film', { rating: 8, backdropUrl: '/art/dune.webp' }),
    ]);

    fireEvent.click(screen.getByText('browse.sort.added'));
    fireEvent.click(await screen.findByText('browse.sort.title'));

    expect(posters()).toEqual(['Dune film', 'Heat film']);
    expect(document.body.innerHTML).toContain('/art/heat.webp');
  });
});

describe('narrowing a catalogue', () => {
  it('to a genre names it over the title and counts what is left', () => {
    films([
      film('m1', 'Dune film', { genres: ['Science Fiction'] }),
      film('m2', 'Heat film', { genres: ['Crime'] }),
    ]);
    const before = screen.queryByText('browse.library');

    narrowTo('Crime');

    expect(before).toBeTruthy();
    expect(screen.queryByText('browse.library')).toBeNull();
    expect(screen.getAllByText('genre.crime')).toHaveLength(2);
    expect(screen.getByText('browse.count.movies 1')).toBeTruthy();
    expect(posters()).toEqual(['Heat film']);
  });

  it('to a genre and back shows every film again', () => {
    films([film('m1', 'Dune film', { genres: ['Drama'] }), film('m2', 'Heat film')]);
    narrowTo('Drama');
    const narrowed = posters();

    fireEvent.click(screen.getByRole('button', { name: 'genre.drama' }));
    fireEvent.click(screen.getByRole('button', { name: 'All, 2 titles' }));

    expect(narrowed).toEqual(['Dune film']);
    expect(posters()).toHaveLength(2);
    expect(screen.getByText('nav.genres')).toBeTruthy();
  });

  it('to a language keeps the films that speak it', async () => {
    films([
      Object.assign(film('m1', 'Dune film'), { audioLanguages: ['en', 'fr'] }),
      Object.assign(film('m2', 'Heat film'), { audioLanguages: ['en'] }),
    ]);

    fireEvent.click(screen.getByText('browse.audioLanguage'));
    fireEvent.click(await screen.findByText('lang.fr'));

    expect(posters()).toEqual(['Dune film']);
  });
});

const inLibrary = (id: string, entry: MediaCard) =>
  Object.assign(entry, { library: LibraryId.parse(id) });

async function openLibrary(name: string) {
  fireEvent.click(await screen.findByRole('button', { name: 'browse.library' }));
  fireEvent.click(await screen.findByText(name));
}

const mixed = () => [
  inLibrary('films', film('m1', 'Heat film', { genres: ['Crime'] })),
  inLibrary('kids', film('m2', 'Up film', { genres: ['Comedy'] })),
  inLibrary('kids', film('m3', 'Cars film', { genres: ['Family'] })),
];

describe('the libraries of a catalogue', () => {
  beforeEach(() => {
    phone.answers['/libraries'] = ['films', 'kids'].map((id) => ({
      id,
      name: `${id} library`,
      kind: 'movies',
      path: '/',
      itemCount: 1,
    }));
  });

  it('are offered only when the films come from several', async () => {
    films(mixed().slice(1));
    await waitFor(() => expect(phone.asked).toContain('/libraries'));

    expect(screen.queryByRole('button', { name: 'browse.library' })).toBeNull();
  });

  it('narrow the films, the count and the genres to the one picked, named over the title', async () => {
    films(mixed());

    await openLibrary('kids library');
    fireEvent.click(screen.getByText('nav.genres'));

    expect(posters()).toEqual(['Cars film', 'Up film']);
    expect(screen.getByText('browse.count.movies 2')).toBeTruthy();
    expect(screen.getAllByText('kids library')).toHaveLength(2);
    expect(screen.queryByRole('button', { name: 'genre.crime, 1 titles' })).toBeNull();
  });

  it('start with no genre', async () => {
    films(mixed());
    narrowTo('Crime');

    await openLibrary('kids library');

    expect(posters()).toEqual(['Cars film', 'Up film']);
    expect(screen.getByText('nav.genres')).toBeTruthy();
  });
});

describe('the alphabet beside a catalogue', () => {
  it('is there for a long list on an upright phone', () => {
    films(alphabet());

    expect(rail()).toBeTruthy();
  });

  it.each([
    ['a short list', alphabet().slice(0, 23)],
    ['titles that all start alike', alphabet().map(({ id }) => film(id, 'A film'))],
  ])('is not there for %s', (_what, entries) => {
    films(entries);

    expect(rail()).toBeNull();
  });

  it('is not there on a phone held sideways', () => {
    windowOf({ width: 844, height: 390 });

    films(alphabet());

    expect(rail()).toBeNull();
  });

  it('puts the titles in order, then goes to the letter pressed', async () => {
    films(alphabet());
    const added = posters();

    fireEvent.click(within(screen.getByRole('navigation')).getByText('M'));

    await waitFor(() => expect(list.scrolledTo).toHaveLength(1));
    expect(added[0]).toBe('Z film');
    expect(posters()[0]).toBe('A film');
    expect(list.scrolledTo[0]).toBeGreaterThan(0);
  });

  it('goes straight to a letter once the titles are in order, further for a later one', async () => {
    films(alphabet());
    const letters = within(screen.getByRole('navigation'));
    fireEvent.click(letters.getByText('D'));
    await waitFor(() => expect(list.scrolledTo).toHaveLength(1));

    fireEvent.click(letters.getByText('S'));

    expect(list.scrolledTo).toHaveLength(2);
    expect(list.scrolledTo[1]).toBeGreaterThan(list.scrolledTo[0] ?? Infinity);
  });

  it('marks the letters on screen, once the titles are in order', async () => {
    films(alphabet());
    scrollList(0, 500);
    const before = rail()?.getAttribute('data-range');

    fireEvent.click(within(screen.getByRole('navigation')).getByText('A'));

    await waitFor(() => expect(rail()?.getAttribute('data-range')).toBe('A-I'));
    expect(before).toBeNull();
  });

  it('stays as drawn while the rows of titles in no letter order go by', () => {
    films(alphabet());
    scrollList(0, 500);
    railDrawn.mockClear();

    scrollList(900, 500);
    scrollList(1800, 500);

    expect(railDrawn).not.toHaveBeenCalled();
  });

  it('is drawn again only where the letters on screen change', async () => {
    films(ALPHABET.flatMap((letter) => manyFilms(letter, letter === 'A' ? 30 : 3)));
    fireEvent.click(within(screen.getByRole('navigation')).getByText('A'));
    scrollList(0, 500);
    await waitFor(() => expect(rail()?.getAttribute('data-range')).toBe('A-A'));
    railDrawn.mockClear();

    scrollList(600, 500);
    const sameLetters = railDrawn.mock.calls.length;
    scrollList(4000, 500);

    expect(sameLetters).toBe(0);
    expect(rail()?.getAttribute('data-range')).not.toBe('A-A');
  });

  it('follows the titles a filter leaves under the same rows', async () => {
    const crimes = new Set(ALPHABET.filter((_, at) => at % 2 === 1));
    films(
      ALPHABET.flatMap((letter) => manyFilms(letter, 4, [crimes.has(letter) ? 'Crime' : 'Drama'])),
    );
    scrollList(0, 500);
    fireEvent.click(within(screen.getByRole('navigation')).getByText('A'));
    await waitFor(() => expect(rail()?.getAttribute('data-range')).toBe('A-C'));

    narrowTo('Crime');

    await waitFor(() => expect(rail()?.getAttribute('data-range')).toBe('B-F'));
  });
});
