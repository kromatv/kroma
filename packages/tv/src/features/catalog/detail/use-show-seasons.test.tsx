// @vitest-environment jsdom

import { type ShowDetail, ShowId } from '@kromatv/client/media';
import { fakeClient } from '@kromatv/client/test';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { useShowSeasons } from '#tv/features/catalog/detail/use-show-seasons.hook';
import { pendingAnswer } from '#tv/features/catalog/pending-answer.fixture';
import { TvClientProvider } from '#tv/shared/navigation/router';
import { show } from '#tv/shared/media.fixtures';

const SILO = ShowId.parse('s1');
const FROM = ShowId.parse('s2');

const detailOf = (id: string, ...numbers: number[]): ShowDetail => ({
  show: show({ id }),
  seasons: numbers.map((number) => ({ number, episodes: [] })),
});

const SHOWS: Record<string, ShowDetail> = { s1: detailOf('s1', 2, 3), s2: detailOf('s2', 1, 3) };

const answer = (id: ShowId) => {
  const detail = SHOWS[id];
  return detail ? Promise.resolve(detail) : Promise.reject(new Error('gone'));
};

async function read(ask: (id: ShowId) => Promise<ShowDetail>, first = SILO) {
  const client = fakeClient({ media: { show: ask } });
  const view = renderHook(({ showId }) => useShowSeasons(showId), {
    initialProps: { showId: first },
    wrapper: ({ children }: { children: ReactNode }) => (
      <TvClientProvider client={client}>{children}</TvClientProvider>
    ),
  });
  await act(async () => undefined);
  return view;
}

describe('the seasons of a series', () => {
  it('open on the first the server lists', async () => {
    const { result } = await read(answer);

    expect(result.current.detail).toBe(SHOWS.s1);
    expect(result.current.season?.number).toBe(2);
    expect(result.current.error).toBeNull();
  });

  it('move to the one picked', async () => {
    const { result } = await read(answer);

    act(() => result.current.pickSeason(3));

    expect(result.current.season?.number).toBe(3);
  });

  it('are none before the server answers, whatever is picked', async () => {
    const { result } = await read(() => new Promise(() => undefined));

    act(() => result.current.pickSeason(3));

    expect(result.current).toMatchObject({ detail: null, error: null, season: null });
  });

  it('are none for a series with no episodes', async () => {
    const { result } = await read(async () => detailOf('s1'));

    expect(result.current.season).toBeNull();
  });

  it('open on the first again for the next series', async () => {
    const { result, rerender } = await read(answer);
    act(() => result.current.pickSeason(3));

    rerender({ showId: FROM });
    const between = result.current.detail;
    await act(async () => undefined);

    expect(between).toBeNull();
    expect(result.current.detail).toBe(SHOWS.s2);
    expect(result.current.season?.number).toBe(1);
  });

  it('ignore an answer that lands once the page is on another series', async () => {
    const late = pendingAnswer<ShowDetail>();
    const ask = vi.fn(answer).mockReturnValueOnce(late.answer);
    const { result, rerender } = await read(ask);
    rerender({ showId: FROM });
    await act(async () => undefined);

    await act(async () => late.land(detailOf('s1', 2)));

    expect(result.current.detail).toBe(SHOWS.s2);
  });

  it.each([
    ['the message of an error', () => Promise.reject(new Error('gone')), 'gone'],
    ['a refusal that is not one as its own text', () => Promise.reject('offline'), 'offline'],
  ])('say why they would not load: %s', async (_what, ask, said) => {
    const { result } = await read(ask);

    expect(result.current.error).toBe(said);
    expect(result.current.detail).toBeNull();
  });
});
