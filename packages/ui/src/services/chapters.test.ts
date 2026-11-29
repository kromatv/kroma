// @vitest-environment jsdom

import type { KromaClient } from '@kromatv/client';
import { type Chapter, ItemId } from '@kromatv/client/media';
import { fakeClient } from '@kromatv/client/test';
import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useChapters } from './chapters.hook';

type Media = KromaClient['media'];

const FILM = ItemId.parse('m1');
const SEQUEL = ItemId.parse('m2');
const CHAPTERS: Chapter[] = [
  { startMs: 0, endMs: 96_000, title: 'Opening' },
  { startMs: 96_000, endMs: 600_000 },
];

function chaptersClient(answer: Media['chapters']) {
  const chapters = vi.fn<Media['chapters']>(answer);
  return { client: fakeClient({ media: { chapters } }), chapters };
}

describe('useChapters', () => {
  it('hands over the chapters the server reads from the file', async () => {
    const { client } = chaptersClient(async () => CHAPTERS);

    const { result } = renderHook(() => useChapters(client, FILM));

    await waitFor(() => expect(result.current).toEqual(CHAPTERS));
  });

  it('draws none when the server cannot say', async () => {
    const { client, chapters } = chaptersClient(async () => {
      throw new Error('503');
    });

    const { result } = renderHook(() => useChapters(client, FILM));

    await waitFor(() => expect(chapters).toHaveBeenCalled());
    expect(result.current).toEqual([]);
  });

  it('never shows one title the chapters of the one before', async () => {
    const { client } = chaptersClient(async (id) =>
      id === FILM ? CHAPTERS : new Promise(() => {}),
    );

    const { result, rerender } = renderHook(({ id }) => useChapters(client, id), {
      initialProps: { id: FILM },
    });
    await waitFor(() => expect(result.current).toEqual(CHAPTERS));
    rerender({ id: SEQUEL });

    expect(result.current).toEqual([]);
  });
});
