// @vitest-environment jsdom

import { SearchHit, TmdbCredit } from '@kromatv/client/media';
import { cleanup, render, screen } from '@testing-library/react';
import type { ReactElement, ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PhoneTitleMenuProps } from '#mobile/components/title-menu/title-menu-props';

interface GridProps {
  cards: { title: string }[];
  header?: ReactElement;
  empty?: ReactElement;
  more?: { heading: ReactElement; cards: { title: string }[] };
}

vi.mock('#mobile/components/title-menu/title-menu.component', () => ({
  TitleMenu: ({ children }: Readonly<PhoneTitleMenuProps>) => children(undefined),
}));
vi.mock('expo-router', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
vi.mock('@kromatv/app', () => ({
  posterWidth: () => 120,
  PersonProfile: ({ name, titleCount }: { name: string; titleCount: number }) => (
    <p>{`${name} · ${titleCount}`}</p>
  ),
}));
vi.mock('#mobile/components/poster-grid.component', () => ({
  PosterGrid: ({ cards, header, empty, more }: GridProps) => (
    <div>
      {header}
      {cards.length ? cards.map((card) => <p key={card.title}>{card.title}</p>) : empty}
      {more?.heading}
      {more?.cards.map((card) => (
        <p key={card.title}>{card.title}</p>
      ))}
    </div>
  ),
}));
vi.mock('#mobile/components/page-header.component', () => ({
  PageHeader: ({ title }: { title: string }) => <h1>{title}</h1>,
}));
vi.mock('#mobile/components/ui', () => ({
  Screen: ({ children }: { children: ReactNode }) => <main>{children}</main>,
  SectionTitle: ({ children, reason }: { children: ReactNode; reason?: string }) => (
    <h2 title={reason}>{children}</h2>
  ),
}));
vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));
vi.mock('#mobile/lib/session', () => ({
  useClient: () => ({
    media: {
      artwork: { posterFor: () => null, showPosterFor: () => null, resolve: () => null },
    },
  }),
}));

const { PersonFilmography } = await import('./person-filmography.component');

afterEach(cleanup);

const ENTRY = { year: 2021, library: 'lib', video: null, addedAt: '2026-01-01T00:00:00Z' };

const DUNE = SearchHit.parse({
  type: 'movie',
  item: {
    ...ENTRY,
    id: 'itm_dune',
    kind: 'movie',
    title: 'Dune',
    metadata: null,
    showId: null,
    showTitle: null,
    season: null,
    episode: null,
    episodeEnd: null,
    episodeTitle: null,
    container: 'mkv',
    durationMs: null,
    relPath: null,
    audio: null,
    audioTracks: [],
    subtitles: [],
    files: [],
  },
});

const PLANET = SearchHit.parse({
  type: 'show',
  show: {
    ...ENTRY,
    id: 'shw_p',
    title: 'Planet',
    metadata: null,
    seasonCount: 2,
    episodeCount: 12,
  },
});

const ARRIVAL = TmdbCredit.parse({ tmdbId: 329_865, title: 'Arrival', mediaType: 'movie' });

describe('a person on the phone once the library answered', () => {
  it('shows who they are and every title the library credits them in', () => {
    render(
      <PersonFilmography
        person="Denis Villeneuve"
        titles={[DUNE, PLANET]}
        detail={null}
        credits={[]}
      />,
    );

    expect(screen.getByText('Denis Villeneuve · 2')).toBeTruthy();
    expect(screen.getByText('Dune')).toBeTruthy();
    expect(screen.getByText('Planet')).toBeTruthy();
  });

  it('says so when neither the library nor the provider credits them in anything', () => {
    render(<PersonFilmography person="Nobody" titles={[]} detail={null} credits={[]} />);

    expect(screen.getByText('person.empty')).toBeTruthy();
  });

  it('waits for the provider before saying the library credits them in nothing', () => {
    render(<PersonFilmography person="Nobody" titles={[]} detail={null} credits={null} />);

    expect(screen.queryByText('person.empty')).toBeNull();
  });

  it('offers the provider titles the library lacks after its own, each under a heading', () => {
    render(
      <PersonFilmography
        person="Denis Villeneuve"
        titles={[DUNE]}
        detail={null}
        credits={[ARRIVAL]}
      />,
    );

    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(headings).toEqual(['discover.sectionLibrary', 'person.filmography']);
    expect(screen.getByText('Dune')).toBeTruthy();
    expect(screen.getByText('Arrival')).toBeTruthy();
  });

  it('shows the provider titles alone when the library credits them in nothing', () => {
    render(<PersonFilmography person="Amy Adams" titles={[]} detail={null} credits={[ARRIVAL]} />);

    expect(screen.getByText('Arrival')).toBeTruthy();
    expect(screen.getByText('person.filmography')).toBeTruthy();
    expect(screen.queryByText('discover.sectionLibrary')).toBeNull();
    expect(screen.queryByText('person.empty')).toBeNull();
  });

  it('names them as the provider does once it has answered', () => {
    render(
      <PersonFilmography
        person="denis villeneuve"
        titles={[DUNE]}
        detail={{ tmdbId: 137427, name: 'Denis Villeneuve', tmdbUrl: 'https://tmdb.example/1' }}
        credits={null}
      />,
    );

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Denis Villeneuve');
  });
});
