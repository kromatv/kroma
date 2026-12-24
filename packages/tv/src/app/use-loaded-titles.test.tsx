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

async function on(client: KromaClient | null, { signedIn } = { signedIn: true }) {
  const view = renderHook((props) => useLoadedTitles(props.client, props), {
    initialProps: { client, signedIn, hasServers: client !== null },
  });
  await settled();
  return view;
}

const status = (view: Awaited<ReturnType<typeof on>>) => view.result.current.loaded.status;

describe('the titles of the server a television is on', () => {
  it('are read once somebody is signed in', async () => {
    const { client, movieCards } = server();
    const view = await on(client, { signedIn: false });
    const before = { status: status(view), asked: movieCards.mock.calls.length };

    view.rerender({ client, signedIn: true, hasServers: true });
    await settled();

    expect(before).toEqual({ status: 'connecting', asked: 0 });
    expect(view.result.current.loaded).toEqual({
      status: 'ready',
      error: '',
      movies: [DUNE],
      shows: [ANDOR],
    });
  });

  it('are being looked for until there is a server, then connecting to it', async () => {
    const view = await on(null, { signedIn: false });
    const before = status(view);

    view.rerender({ client: server().client, signedIn: false, hasServers: true });

    expect(before).toBe('discovering');
    expect(status(view)).toBe('connecting');
  });

  it('connect again when the television moves to another server', async () => {
    const view = await on(server().client);

    view.rerender({ client: server(HEAT).client, signedIn: true, hasServers: true });
    const between = view.result.current.loaded;
    await settled();

    expect(between).toMatchObject({ status: 'connecting', movies: [DUNE] });
    expect(view.result.current.loaded).toMatchObject({ status: 'ready', movies: [HEAT] });
  });

  it('stay as they were when the last server is forgotten', async () => {
    const view = await on(server().client);

    view.rerender({ client: server().client, signedIn: true, hasServers: false });
    await settled();

    expect(status(view)).toBe('ready');
  });

  it('stay as they were when the server they came from is saved', async () => {
    const { client } = server();
    const view = await on(client);
    view.rerender({ client, signedIn: true, hasServers: false });

    view.rerender({ client, signedIn: true, hasServers: true });

    expect(status(view)).toBe('ready');
  });

  it('are behind the reason the server gives for not answering', async () => {
    const { client, movieCards } = server();
    movieCards.mockRejectedValue(new Error('unreachable'));

    const view = await on(client);

    expect(view.result.current.loaded).toMatchObject({ status: 'error', error: 'unreachable' });
  });

  it('are read again without a word, and kept when that fails', async () => {
    const { client, movieCards } = server();
    const view = await on(client);
    movieCards.mockResolvedValueOnce([HEAT]).mockRejectedValueOnce(new Error('unreachable'));

    await act(() => view.result.current.refresh(client));
    const refreshed = view.result.current.loaded;
    await act(() => view.result.current.refresh(client));

    expect(refreshed).toMatchObject({ status: 'ready', movies: [HEAT] });
    expect(view.result.current.loaded).toBe(refreshed);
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

  it('are not those of a server left before it refused', async () => {
    const left = server();
    left.movieCards.mockReturnValue(Promise.reject(new Error('unreachable')));
    const view = renderHook((props) => useLoadedTitles(props.client, props), {
      initialProps: { client: left.client, signedIn: true, hasServers: true },
    });

    view.rerender({ client: server(HEAT).client, signedIn: true, hasServers: true });
    await settled();

    expect(view.result.current.loaded).toMatchObject({ status: 'ready', error: '' });
  });
});
