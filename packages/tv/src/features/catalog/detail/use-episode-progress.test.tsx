// @vitest-environment jsdom

import type { KromaClient } from '@kromatv/client';
import { ItemId, type ProgressEntry, ShowId } from '@kromatv/client/media';
import { fakeClient } from '@kromatv/client/test';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useEpisodeProgress } from '#tv/features/catalog/detail/use-episode-progress.hook';
import { pendingAnswer } from '#tv/features/catalog/pending-answer.fixture';
import { TvClientProvider } from '#tv/shared/navigation/router';

const marks = vi.hoisted(() => ({ watched: new Set<string>(), toggle: vi.fn() }));

vi.mock('#tv/shared/providers/watched.component', () => ({
  useWatched: () => ({ has: (id: string) => marks.watched.has(id), toggle: marks.toggle }),
}));

const SILO = ShowId.parse('s1');
const FROM = ShowId.parse('s2');
const PILOT = ItemId.parse('e1');

const at = (positionMs: number): ProgressEntry[] => [
  { itemId: PILOT, positionMs, durationMs: 1200, updatedAt: '' },
];

function onClient(client: KromaClient) {
  return ({ children }: { children: ReactNode }) => (
    <TvClientProvider client={client}>{children}</TvClientProvider>
  );
}

async function read(progress: () => Promise<ProgressEntry[]>) {
  const wrapper = onClient(fakeClient({ playback: { progress } }));
  const view = renderHook(({ showId }) => useEpisodeProgress(showId), {
    initialProps: { showId: SILO },
    wrapper,
  });
  await act(async () => undefined);
  return view;
}

beforeEach(() => {
  marks.watched.clear();
  vi.clearAllMocks();
});

describe('how far the viewer is in the episodes of a series', () => {
  it('is what the server says, and nothing for an episode never started', async () => {
    const { result } = await read(async () => at(300));

    expect(result.current.of(PILOT)).toBe(25);
    expect(result.current.of(ItemId.parse('e2'))).toBeNull();
  });

  it('is something as soon as an episode was started', async () => {
    const { result } = await read(async () => at(1));

    expect(result.current.of(PILOT)).toBe(0);
  });

  it('is read again for the next series', async () => {
    const progress = vi.fn(async () => at(300));
    const { result, rerender } = await read(progress);
    progress.mockResolvedValue(at(600));

    rerender({ showId: FROM });
    await act(async () => undefined);

    expect(result.current.of(PILOT)).toBe(50);
  });

  it('is nothing when the server cannot say', async () => {
    const { result } = await read(() => Promise.reject(new Error('offline')));

    expect(result.current.of(PILOT)).toBeNull();
  });

  it('drops an answer that lands once the page is on another series', async () => {
    const { answer, land } = pendingAnswer<ProgressEntry[]>();
    const progress = vi.fn(async () => at(600)).mockReturnValueOnce(answer);
    const { result, rerender } = await read(progress);
    rerender({ showId: FROM });
    await act(async () => undefined);

    await act(async () => land(at(300)));

    expect(result.current.of(PILOT)).toBe(50);
  });

  it('goes at once when the episode is marked watched', async () => {
    const { result } = await read(async () => at(300));

    act(() => result.current.toggleWatched(PILOT));

    expect(marks.toggle).toHaveBeenCalledWith(PILOT);
    expect(result.current.of(PILOT)).toBeNull();
  });

  it('stays when the episode is marked unwatched', async () => {
    marks.watched.add(PILOT);
    const { result } = await read(async () => at(300));

    act(() => result.current.toggleWatched(PILOT));

    expect(marks.toggle).toHaveBeenCalledWith(PILOT);
    expect(result.current.of(PILOT)).toBe(25);
  });
});
