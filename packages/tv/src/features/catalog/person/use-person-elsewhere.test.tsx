import { SearchHit, TmdbCredit } from '@kromatv/client/media';
import { I18nProvider } from '@kromatv/ui';
import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

const nav = vi.hoisted(() => ({ go: vi.fn() }));
const client = vi.hoisted(() => ({
  media: { artwork: { resolve: (url?: string | null, width?: number) => `${url}@${width}` } },
}));
vi.mock('#tv/shared/navigation/router', () => ({ useClient: () => client, useNav: () => nav }));

import { mediaItem, metadata } from '#tv/shared/media.fixtures';
import { usePersonElsewhere } from './use-person-elsewhere.hook';

const inEnglish = ({ children }: Readonly<{ children: ReactNode }>) => (
  <I18nProvider locale="en">{children}</I18nProvider>
);

const elsewhere = (...args: Parameters<typeof usePersonElsewhere>) =>
  renderHook(() => usePersonElsewhere(...args), { wrapper: inEnglish });

const DUNE = TmdbCredit.parse({
  tmdbId: 438_631,
  title: 'Dune',
  mediaType: 'movie',
  year: 2021,
  posterUrl: 'https://image.tmdb.test/dune.jpg',
  character: 'Paul Atreides',
});
const ARRIVAL = TmdbCredit.parse({ tmdbId: 329_865, title: 'Arrival', mediaType: 'movie' });
const DOCS = TmdbCredit.parse({ tmdbId: 90_001, title: 'Making Of', mediaType: 'tv', year: 2022 });

const held = (tmdbId: number) =>
  SearchHit.parse({
    type: 'movie',
    item: mediaItem({ id: `itm_${tmdbId}`, title: 'held', metadata: metadata({ tmdbId }) }),
  });

describe('the provider titles a person page offers beyond the library', () => {
  it('is nothing until both the library and the provider have answered', () => {
    const waitingOnProvider = elsewhere(null, []);
    const waitingOnLibrary = elsewhere([DUNE], null);

    expect(waitingOnProvider.result.current).toBeNull();
    expect(waitingOnLibrary.result.current).toBeNull();
  });

  it('leaves out what the library holds and says the year and the part', () => {
    const { result } = elsewhere([DUNE, ARRIVAL], [held(329_865)]);

    const cards = result.current ?? [];

    expect(cards.map((card) => card.title)).toEqual(['Dune']);
    expect(cards[0]?.overline).toBe('2021 · Paul Atreides');
    expect(cards[0]?.poster(203)).toBe('https://image.tmdb.test/dune.jpg@203');
  });

  it('says the job held on a title the person worked on', () => {
    const directed = TmdbCredit.parse({ ...ARRIVAL, year: 2016, job: 'Director' });

    const { result } = elsewhere([directed], []);

    expect(result.current?.[0]?.overline).toBe('2016 · Director');
  });

  it('adds no second line to a credit with neither a year nor a part', () => {
    const { result } = elsewhere([ARRIVAL], []);

    expect(result.current?.[0]?.overline).toBeUndefined();
  });

  it.each([
    ['a show', DOCS, { kind: 'show', tmdbId: 90_001, title: 'Making Of', year: 2022 }],
    ['a film', ARRIVAL, { kind: 'movie', tmdbId: 329_865, title: 'Arrival', year: null }],
  ])('opens %s on its discover page as a title the library lacks', (_, credit, named) => {
    const { result } = elsewhere([credit], []);

    result.current?.[0]?.onClick();

    expect(nav.go).toHaveBeenCalledWith('discover', {
      entry: expect.objectContaining({ ...named, inLibrary: false, requestStatus: null }),
    });
  });
});
