// @vitest-environment jsdom

import { SearchHit } from '@kromatv/client/media';
import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const H = vi.hoisted(() => {
  const go = vi.fn();
  const artwork = {
    posterFor: vi.fn((item: { id: string }, width: number) => `poster:${item.id}:${width}`),
    showPosterFor: vi.fn((show: { id: string }, width: number) => `show:${show.id}:${width}`),
  };
  return { go, client: { media: { artwork } }, nav: { go } };
});
vi.mock('#tv/shared/navigation/router', () => ({
  useClient: () => H.client,
  useNav: () => H.nav,
}));

import { usePersonCards } from './use-person-cards.hook';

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

const DOC = SearchHit.parse({
  type: 'show',
  show: {
    ...ENTRY,
    id: 'shw_doc',
    title: 'Planet',
    metadata: null,
    seasonCount: 2,
    episodeCount: 12,
  },
});

const EPISODE = SearchHit.parse({ ...DUNE, type: 'episode' });

beforeEach(() => {
  vi.clearAllMocks();
});

describe('the cards of a TV person page', () => {
  it('has no cards until the titles are known', () => {
    const { result } = renderHook(() => usePersonCards(null, 'Denis Villeneuve', vi.fn()));

    expect(result.current.cards).toBeNull();
  });

  it('draws a card for each film and show, and none for an episode', () => {
    const { result } = renderHook(() =>
      usePersonCards([DUNE, DOC, EPISODE], 'Denis Villeneuve', vi.fn()),
    );

    const cards = result.current.cards ?? [];

    expect(cards.map((card) => card.title)).toEqual(['Dune', 'Planet']);
    expect(cards.map((card) => card.poster(200))).toEqual([
      'poster:itm_dune:200',
      'show:shw_doc:200',
    ]);
  });

  it('opens a title on press and holds it on a long press', () => {
    const hold = vi.fn();
    const { result } = renderHook(() => usePersonCards([DUNE, DOC], 'Denis Villeneuve', hold));
    const [film, show] = result.current.cards ?? [];

    film?.onClick();
    show?.onClick();
    film?.onLongPress?.();
    show?.onLongPress?.();

    expect(H.go.mock.calls.map(([route]) => route)).toEqual(['movie', 'show']);
    expect(hold.mock.calls.map(([title]) => title.kind)).toEqual(['movie', 'show']);
  });
});
