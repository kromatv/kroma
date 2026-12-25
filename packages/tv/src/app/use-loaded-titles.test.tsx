// @vitest-environment jsdom

import type { KromaClient } from '@kromatv/client';
import { fakeClient } from '@kromatv/client/test';
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useLoadedTitles } from '#tv/app/use-loaded-titles.hook';
import { mediaCard, show } from '#tv/shared/media.fixtures';

const DUNE = mediaCard({ id: 'm1', title: 'Dune' });
const HEAT = mediaCard({ id: 'm2', title: 'Heat' });
const ANDOR = show({ id: 's1', title: 'Andor' });

function server(movie = DUNE) {
  const movieCards = vi.fn(() => Promise.resolve([movie]));
  const showCards = vi.fn(() => Promise.resolve([ANDOR]));
  return { client: fakeClient({ media: { movieCards, showCards } }), movieCards };
}

const settled = () => act(() => Promise.resolve());

async function on(client: KromaClient | null) {
  const view = renderHook(useLoadedTitles, { initialProps: client });
  await settled();
  return view;
}

describe('the titles of the server a television is on', () => {
  it('are read as soon as somebody is signed in', async () => {
    const { client } = server();
    const view = await on(null);
    const before = view.result.current.loaded;

    view.rerender(client);
    await settled();

    expect(before).toEqual({ from: null, movies: [], shows: [] });
    expect(view.result.current.loaded).toEqual({ from: client, movies: [DUNE], shows: [ANDOR] });
  });

  it('are those of the server before until the next one answers', async () => {
    const before = server().client;
    const next = server(HEAT).client;
    const view = await on(before);

    view.rerender(next);
    const between = view.result.current.loaded;
    await settled();

    expect(between).toMatchObject({ from: before, movies: [DUNE] });
    expect(view.result.current.loaded).toMatchObject({ from: next, movies: [HEAT] });
  });

  it('are read again without a word, and kept when that fails', async () => {
    const { client, movieCards } = server();
    const view = await on(client);
    movieCards.mockResolvedValueOnce([HEAT]).mockRejectedValueOnce(new Error('unreachable'));

    await act(() => view.result.current.refresh(client));
    const refreshed = view.result.current.loaded;
    await act(() => view.result.current.refresh(client));

    expect(refreshed.movies).toEqual([HEAT]);
    expect(view.result.current.loaded).toBe(refreshed);
  });

  it('come with the next reading when the server could not answer the first', async () => {
    const { client, movieCards } = server();
    movieCards.mockRejectedValueOnce(new Error('unreachable'));
    const view = await on(client);
    const before = view.result.current.loaded;

    await act(() => view.result.current.refresh(client));

    expect(before.from).toBeNull();
    expect(view.result.current.loaded).toMatchObject({ from: client, movies: [DUNE] });
  });

  it('are the very same news when the server gives the same lists again', async () => {
    const lists = { movies: [DUNE], shows: [ANDOR] };
    const client = fakeClient({
      media: { movieCards: async () => lists.movies, showCards: async () => lists.shows },
    });
    const view = await on(client);
    const before = view.result.current.loaded;

    await act(() => view.result.current.refresh(client));

    expect(view.result.current.loaded).toBe(before);
  });

  it('are not those of a server left before it answered', async () => {
    const left = server();
    const { client } = server(HEAT);
    const view = await on(client);

    await act(() => view.result.current.refresh(left.client));

    expect(view.result.current.loaded).toMatchObject({ from: client, movies: [HEAT] });
  });
});
