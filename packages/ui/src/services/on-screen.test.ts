// @vitest-environment jsdom

import type { KromaClient } from '@kromatv/client';
import { ItemId, type OnScreen } from '@kromatv/client/media';
import { fakeClient } from '@kromatv/client/test';
import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useOnScreen } from './on-screen.hook';

type Media = KromaClient['media'];

const FILM = ItemId.parse('m1');
const SEQUEL = ItemId.parse('m2');
const SEEN = [{ startMs: 0, endMs: 60_000 }];
const SONG = { title: 'Paper Boats', startMs: 0, endMs: 60_000 };

const resolve = (url?: string | null, width?: number) =>
  url ? `https://tv${url}?w=${width}` : null;

function answering(answer: () => Promise<OnScreen>) {
  const asked = vi.fn<Media['onScreen']>(answer);
  return { client: fakeClient({ media: { onScreen: asked, artwork: { resolve } } }), asked };
}

describe('useOnScreen', () => {
  it('hands over the cast with their photos, and the songs', async () => {
    const { client } = answering(async () => ({
      cast: [
        { name: 'Ada Moreau', tmdbId: 7, character: 'Vane', profileUrl: '/p/7.jpg', seen: SEEN },
        { name: 'June Park', seen: SEEN },
      ],
      songs: [SONG],
    }));

    const { result } = renderHook(() => useOnScreen(client, FILM));

    await waitFor(() => expect(result.current?.songs).toEqual([SONG]));
    expect(result.current?.cast).toMatchObject([
      { id: '7', name: 'Ada Moreau', character: 'Vane', photo: 'https://tv/p/7.jpg?w=96' },
      { id: 'June Park', name: 'June Park', photo: null },
    ]);
  });

  it('has neither for a film the server has not read', async () => {
    const { client } = answering(async () => ({}));

    const { result } = renderHook(() => useOnScreen(client, FILM));

    await waitFor(() => expect(result.current).toEqual({ cast: [], songs: [] }));
  });

  it('asks nothing without a client', () => {
    const { result } = renderHook(() => useOnScreen(null, FILM));

    expect(result.current).toBeUndefined();
  });

  it('never shows the answer of one title over the next', async () => {
    const { client, asked } = answering(async () => ({ songs: [SONG] }));
    const { result, rerender } = renderHook(({ id }) => useOnScreen(client, id), {
      initialProps: { id: FILM },
    });
    await waitFor(() => expect(result.current).toBeDefined());
    asked.mockReturnValue(new Promise(() => {}));

    rerender({ id: SEQUEL });

    expect(result.current).toBeUndefined();
  });
});
