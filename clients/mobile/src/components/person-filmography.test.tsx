// @vitest-environment jsdom

import { SearchHit } from '@kromatv/client/media';
import { cleanup, render, screen } from '@testing-library/react';
import type { ReactElement, ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

interface GridProps {
  cards: { title: string }[];
  header?: ReactElement;
  empty?: ReactElement;
}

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
  PosterGrid: ({ cards, header, empty }: GridProps) => (
    <div>
      {header}
      {cards.length ? cards.map((card) => <p key={card.title}>{card.title}</p>) : empty}
    </div>
  ),
}));
vi.mock('#mobile/components/page-header.component', () => ({
  PageHeader: ({ title }: { title: string }) => <h1>{title}</h1>,
}));
vi.mock('#mobile/components/ui', () => ({
  Screen: ({ children }: { children: ReactNode }) => <main>{children}</main>,
  EmptyState: ({ title }: { title: string }) => <p>{title}</p>,
}));
vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));
vi.mock('#mobile/lib/session', () => ({
  useClient: () => ({
    media: { artwork: { posterFor: () => null, showPosterFor: () => null } },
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

describe('a person on the phone once the library answered', () => {
  it('shows who they are and every title the library credits them in', () => {
    render(<PersonFilmography person="Denis Villeneuve" titles={[DUNE, PLANET]} detail={null} />);

    expect(screen.getByText('Denis Villeneuve · 2')).toBeTruthy();
    expect(screen.getByText('Dune')).toBeTruthy();
    expect(screen.getByText('Planet')).toBeTruthy();
  });

  it('says so when the library credits them in nothing', () => {
    render(<PersonFilmography person="Nobody" titles={[]} detail={null} />);

    expect(screen.getByText('person.empty')).toBeTruthy();
  });

  it('names them as the provider does once it has answered', () => {
    render(
      <PersonFilmography
        person="denis villeneuve"
        titles={[DUNE]}
        detail={{ tmdbId: 137427, name: 'Denis Villeneuve', tmdbUrl: 'https://tmdb.example/1' }}
      />,
    );

    expect(screen.getByRole('heading').textContent).toBe('Denis Villeneuve');
  });
});
