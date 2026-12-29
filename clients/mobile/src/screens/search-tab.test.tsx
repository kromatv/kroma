import { MediaItem } from '@kromatv/client/media';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CardModel } from '#mobile/components/cards';
import type { PhoneTitleMenuProps } from '#mobile/components/title-menu/title-menu-props';
import { deferred } from '#mobile/lib/deferred.fixture';
import { movie } from '#mobile/lib/downloads/media-item.fixture';
import { filmCard, seriesCard } from '#mobile/lib/offline/catalogue.fixture';
import { openScreen, resetSignedInPhone, signedInPhone } from './signed-in-phone.fixture';

const phone = vi.hoisted(() => ({ reachable: true, play: vi.fn() }));

vi.mock('#mobile/components/title-menu/title-menu.component', () => ({
  TitleMenu: ({ children }: Readonly<PhoneTitleMenuProps>) => children(undefined),
}));
vi.mock('expo-router', () => ({ useRouter: () => signedInPhone.router }));
vi.mock('#mobile/lib/i18n', async () => (await import('./signed-in-phone.fixture')).i18nStub);
vi.mock('#mobile/lib/play.hook', () => ({ usePlay: () => ({ play: phone.play }) }));
vi.mock('#mobile/lib/offline/offline', () => ({ useServerReachable: () => phone.reachable }));
vi.mock('#mobile/lib/session', () => ({
  useClient: () => signedInPhone.client,
  useSession: () => ({ user: null }),
}));
vi.mock('#mobile/components/poster-grid.component', () => ({
  PosterGrid: ({
    header,
    cards,
    footer,
  }: {
    header: ReactNode;
    cards: CardModel[];
    footer?: ReactNode;
  }) => (
    <>
      {header}
      {cards.map((card) => (
        <p key={card.key} data-drawn="">
          {card.title}
        </p>
      ))}
      {footer}
    </>
  ),
}));

const { default: Search } = await import('../app/(app)/(tabs)/search');

const titled = (n: number) => MediaItem.parse({ ...movie([]), id: `i${n}`, title: `Title ${n}` });

const HEAT = MediaItem.parse({ ...movie([]), title: 'Heat' });

const beyond = (title: string, inLibrary: string | null) => ({
  kind: 'movie',
  tmdbId: title.length,
  title,
  year: 1995,
  posterUrl: null,
  backdropUrl: null,
  overview: null,
  rating: null,
  inLibrary: inLibrary !== null,
  localId: inLibrary,
  requestId: null,
  requestStatus: null,
  requestProgress: null,
});

const found = (results: unknown[], people: unknown[] = []) => {
  signedInPhone.answers['/search?q=heat&view=card&limit=60'] = { query: 'heat', results, people };
};

const drawn = () =>
  [...document.querySelectorAll('[data-drawn]')].map((title) => title.textContent);

const crime = (title: string) => {
  const card = filmCard(title, title, title);
  return { ...card, metadata: { ...card.metadata, tmdbId: title.length, genres: ['Crime'] } };
};

const holdsOnThePhone = (...titles: string[]) => {
  signedInPhone.answers['/movies?view=card'] = titles.map(crime);
  signedInPhone.answers['/shows?view=card'] = [];
};

const type = (query: string) =>
  fireEvent.change(screen.getByLabelText('search.placeholder'), {
    target: { value: query },
  });

const searchFor = (query: string) => {
  openScreen(<Search />);
  type(query);
};

beforeEach(() => {
  resetSignedInPhone();
  phone.reachable = true;
  signedInPhone.answers['/for-you'] = [];
});

describe('the search tab before a query', () => {
  it('suggests titles for the profile', async () => {
    signedInPhone.answers['/for-you'] = [titled(1), titled(2)];

    openScreen(<Search />);

    expect(await screen.findByText('Title 1')).toBeTruthy();
    expect(screen.getByText('content.forYou')).toBeTruthy();
    expect(screen.getByText('Title 2')).toBeTruthy();
  });

  it('suggests twelve titles at most', async () => {
    signedInPhone.answers['/for-you'] = Array.from({ length: 14 }, (_, n) => titled(n + 1));

    openScreen(<Search />);

    expect(await screen.findByText('Title 12')).toBeTruthy();
    expect(screen.queryByText('Title 13')).toBeNull();
  });

  it('draws no suggestions while it has none', () => {
    openScreen(<Search />);

    expect(screen.getByText('nav.search')).toBeTruthy();
    expect(screen.queryByText('content.forYou')).toBeNull();
  });

  it('opens a suggested title', async () => {
    signedInPhone.answers['/for-you'] = [titled(1)];
    openScreen(<Search />);

    fireEvent.click(await screen.findByText('Title 1'));

    expect(signedInPhone.router.push).toHaveBeenCalledWith('/item/i1');
  });

  it('plays a suggested title without opening its page', async () => {
    signedInPhone.answers['/for-you'] = [titled(1)];
    openScreen(<Search />);
    const playTitle = await screen.findByRole('button', { name: 'content.play, Title 1' });

    fireEvent.click(playTitle);

    expect(phone.play).toHaveBeenCalledWith('i1');
    expect(signedInPhone.router.push).not.toHaveBeenCalled();
  });

  it('offers the genres of the library', async () => {
    holdsOnThePhone('Heat');

    openScreen(<Search />);

    expect(await screen.findByText('search.browseGenres')).toBeTruthy();
  });

  it('asks the server nothing for a single letter', async () => {
    signedInPhone.answers['/for-you'] = [titled(1)];
    searchFor('h');

    await screen.findByText('Title 1');
    await new Promise((done) => setTimeout(done, 350));

    expect(signedInPhone.asked.some((path) => path.startsWith('/search'))).toBe(false);
    expect(screen.getByText('content.forYou')).toBeTruthy();
  });
});

describe('the search tab once two letters are typed', () => {
  it('waits, then lists the films and the shows of the library', async () => {
    found([
      { type: 'movie', item: HEAT },
      { type: 'show', show: seriesCard('s1', 'Heated Rivalry') },
    ]);

    searchFor(' heat ');

    expect(await screen.findByText('common.loading')).toBeTruthy();
    expect(await screen.findByText('Heat')).toBeTruthy();
    expect(screen.getByText('Heated Rivalry')).toBeTruthy();
    expect(screen.getByText('discover.sectionLibrary')).toBeTruthy();
    expect(screen.queryByText('discover.sectionDiscover')).toBeNull();
  });

  it('searches from the second letter on', async () => {
    signedInPhone.answers['/search?q=he&view=card&limit=60'] = {
      query: 'he',
      results: [{ type: 'movie', item: HEAT }],
    };

    searchFor('he');

    expect(await screen.findByText('Heat')).toBeTruthy();
  });

  it('lists apart what the provider holds beyond the library', async () => {
    found([]);
    signedInPhone.answers['/discover/search?q=heat'] = {
      page: 1,
      totalPages: 1,
      results: [beyond('Heat Wave', null), beyond('Heat', 'f1')],
    };

    searchFor('heat');

    expect(await screen.findByText('Heat Wave')).toBeTruthy();
    expect(screen.getByText('discover.sectionDiscover')).toBeTruthy();
    expect(screen.queryByText('Heat')).toBeNull();
    expect(screen.queryByText('discover.sectionLibrary')).toBeNull();
  });

  it('lists the people matched by name', async () => {
    found([], [{ name: 'Heather Graham', titles: 2 }]);

    searchFor('heat');

    expect(await screen.findByText('Heather Graham')).toBeTruthy();
    expect(screen.queryByText('search.noResults')).toBeNull();
  });

  it('waits for the provider before it says that nothing matches', async () => {
    const provider = deferred<unknown>();
    found([]);
    signedInPhone.answers['/discover/search?q=heat'] = provider.promise;
    searchFor('heat');
    await waitFor(() => expect(signedInPhone.asked).toContain('/search?q=heat&view=card&limit=60'));
    await act(() => new Promise((done) => setTimeout(done, 30)));

    expect(screen.getByText('common.loading')).toBeTruthy();
    provider.resolve({ page: 1, totalPages: 1, results: [beyond('Heat Wave', null)] });

    expect(await screen.findByText('Heat Wave')).toBeTruthy();
  });

  it('says that nothing matches', async () => {
    found([]);
    signedInPhone.answers['/discover/search?q=heat'] = { page: 1, totalPages: 1, results: [] };

    searchFor('heat');

    expect(await screen.findByText('search.noResults')).toBeTruthy();
  });

  it('says so above the suggestions when the server fails', async () => {
    signedInPhone.answers['/for-you'] = [titled(1)];

    searchFor('heat');

    expect(await screen.findByText('common.loading')).toBeTruthy();
    expect(await screen.findByText('Title 1')).toBeTruthy();
    expect(screen.getByText('requests.searchFailed')).toBeTruthy();
    expect(screen.queryByText('search.noResults')).toBeNull();
  });

  it('says so above what it still found when the provider fails', async () => {
    found([{ type: 'movie', item: HEAT }]);

    searchFor('heat');

    expect(await screen.findByText('Heat')).toBeTruthy();
    expect(await screen.findByText('requests.searchFailed')).toBeTruthy();
  });

  it('says nothing failed when both answered', async () => {
    found([{ type: 'movie', item: HEAT }]);
    signedInPhone.answers['/discover/search?q=heat'] = { page: 1, totalPages: 1, results: [] };

    searchFor('heat');

    expect(await screen.findByText('Heat')).toBeTruthy();
    await waitFor(() => expect(signedInPhone.asked).toContain('/discover/search?q=heat'));
    expect(screen.queryByText('requests.searchFailed')).toBeNull();
  });

  it('keeps the last results on screen while the next letters are looked up', async () => {
    found([{ type: 'movie', item: HEAT }]);
    searchFor('heat');
    await screen.findByText('Heat');

    type('');
    await screen.findByText('nav.search');
    await waitFor(() => expect(screen.queryByText('Heat')).toBeNull());
    type('hea');

    expect(await screen.findByText('Heat')).toBeTruthy();
    expect(screen.queryByText('common.loading')).toBeNull();
  });

  it('lists what the phone holds at each letter, before the server is asked', async () => {
    holdsOnThePhone('Heat', 'Heathers', 'Dune');
    openScreen(<Search />);
    await screen.findByText('search.browseGenres');

    type('hea');
    const first = drawn();
    type('heath');

    expect(first).toEqual(['Heat', 'Heathers']);
    expect(drawn()).toEqual(['Heathers']);
    expect(signedInPhone.asked.some((path) => path.startsWith('/search'))).toBe(false);
  });

  it('leaves in place what it drew when the server answers', async () => {
    holdsOnThePhone('Heat', 'Heathers');
    found(
      [
        { type: 'show', show: seriesCard('s1', 'The Heat of the Night') },
        { type: 'movie', item: crime('Heathers') },
      ],
      [{ name: 'Heather Graham', titles: 2 }],
    );
    openScreen(<Search />);
    await screen.findByText('search.browseGenres');

    type('heat');
    const person = await screen.findByText('Heather Graham');

    expect(drawn()).toEqual(['Heat', 'Heathers', 'The Heat of the Night']);
    expect(
      screen.getByText('The Heat of the Night').compareDocumentPosition(person) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('drops what the server found for a word once another one is typed', async () => {
    holdsOnThePhone('Heat', 'Ronin');
    found([{ type: 'show', show: seriesCard('s1', 'The Heat of the Night') }]);
    openScreen(<Search />);
    await screen.findByText('search.browseGenres');
    type('heat');
    await screen.findByText('The Heat of the Night');

    type('hea');
    const shorter = drawn();
    type('ronin');

    expect(shorter).toEqual(['Heat', 'The Heat of the Night']);
    expect(drawn()).toEqual(['Ronin']);
  });

  it('puts the people first when no title the phone holds has the name', async () => {
    found([{ type: 'movie', item: HEAT }], [{ name: 'Heather Graham', titles: 2 }]);

    searchFor('heat');
    const person = await screen.findByText('Heather Graham');

    expect(
      person.compareDocumentPosition(screen.getByText('Heat')) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('does not say that nothing matches before the server was asked', async () => {
    found([{ type: 'movie', item: HEAT }]);

    searchFor('heat');

    expect(screen.getByText('common.loading')).toBeTruthy();
    expect(screen.queryByText('search.noResults')).toBeNull();
    expect(await screen.findByText('Heat')).toBeTruthy();
  });

  it('searches what the phone kept while the server is out of reach', async () => {
    phone.reachable = false;

    searchFor('heat');

    expect(await screen.findByText('offline.searchKept')).toBeTruthy();
  });
});
