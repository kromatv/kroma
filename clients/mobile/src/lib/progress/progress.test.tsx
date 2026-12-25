import type { KromaClient } from '@kromatv/client';
import { ItemId, type ProgressEntry } from '@kromatv/client/media';
import { readsKey } from '@kromatv/client/query';
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const disk = vi.hoisted(() => ({ held: '[]' }));
vi.mock('expo-file-system/legacy', () => ({
  documentDirectory: 'file:///docs/',
  makeDirectoryAsync: vi.fn(async () => undefined),
  readAsStringAsync: vi.fn(async () => disk.held),
  writeAsStringAsync: vi.fn(async (_path: string, body: string) => {
    disk.held = body;
  }),
}));

import { ProgressQueueProvider, useProgressQueue } from './index';

const ITEM = ItemId.parse('itm-1');
const SERVER = 'https://kroma.test';

function fakeClient(
  save: (itemId: ItemId, positionMs: number) => Promise<unknown>,
  current: () => Promise<ProgressEntry | null> = async () => null,
): KromaClient {
  return {
    baseUrl: SERVER,
    playback: { save, itemProgress: current },
  } as unknown as KromaClient;
}

function mounted(client: KromaClient, queryClient = new QueryClient()) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <ProgressQueueProvider client={client} userId="usr-1">
        {children}
      </ProgressQueueProvider>
    </QueryClientProvider>
  );
  return renderHook(() => useProgressQueue(), { wrapper });
}

const POSITION = { itemId: ITEM, positionMs: 600_000, durationMs: 3_600_000, reachedEnd: false };

function queued(): unknown[] {
  return JSON.parse(disk.held) as unknown[];
}

beforeEach(() => {
  disk.held = '[]';
  onlineManager.setOnline(true);
});

describe('a position the server refused', () => {
  it('is held on disk until something takes it', async () => {
    const { result } = mounted(fakeClient(async () => undefined));

    act(() => result.current.remember(POSITION));

    await waitFor(() => expect(queued()).toHaveLength(1));
    expect(queued()[0]).toMatchObject({
      serverUrl: SERVER,
      userId: 'usr-1',
      itemId: ITEM,
      positionMs: 600_000,
      reachedEnd: false,
    });
  });

  it('is dropped once a live save has settled the same title', async () => {
    const { result } = mounted(fakeClient(async () => undefined));
    act(() => result.current.remember(POSITION));
    await waitFor(() => expect(queued()).toHaveLength(1));

    act(() => result.current.settle(ITEM));

    await waitFor(() => expect(queued()).toEqual([]));
  });

  it('is told to whoever opens the title, and to no one for another', async () => {
    const { result } = mounted(fakeClient(async () => undefined));

    act(() => result.current.remember(POSITION));

    expect(await result.current.held(ITEM)).toMatchObject({ positionMs: 600_000 });
    expect(await result.current.held(ItemId.parse('itm-2'))).toBeNull();
  });

  it('stays with the account that played it', async () => {
    disk.held = heldPosition({ userId: 'usr-2' });
    const { result } = mounted(fakeClient(async () => undefined));

    expect(await result.current.held(ITEM)).toBeNull();
  });
});

const heldPosition = (over: { userId?: string } = {}) =>
  JSON.stringify([
    {
      serverUrl: SERVER,
      userId: 'usr-1',
      itemId: ITEM,
      positionMs: 900_000,
      durationMs: 3_600_000,
      reachedEnd: false,
      capturedAt: Date.now(),
      attempts: 0,
      ...over,
    },
  ]);

describe('replaying what the device was holding', () => {
  it('sends it at launch and forgets it once the server answers', async () => {
    const saved: number[] = [];
    disk.held = heldPosition();

    mounted(
      fakeClient(async (_itemId, positionMs) => {
        saved.push(positionMs);
      }),
    );

    await waitFor(() => expect(saved).toEqual([900_000]));
    await waitFor(() => expect(queued()).toEqual([]));
  });

  it('leaves nothing waiting once the account is gone, though the server came back meanwhile', async () => {
    vi.useFakeTimers();
    disk.held = heldPosition();
    const screen = mounted(fakeClient(() => Promise.reject(new TypeError('unreachable'))));
    onlineManager.setOnline(false);
    onlineManager.setOnline(true);
    await vi.advanceTimersByTimeAsync(0);

    screen.unmount();

    expect(vi.getTimerCount()).toBe(0);
  });

  it('asks again for the positions on screen once the server took it', async () => {
    disk.held = heldPosition();
    const queryClient = new QueryClient();
    const listed = readsKey(SERVER, 'playback', 'progress');
    queryClient.setQueryData(listed, []);

    mounted(
      fakeClient(async () => undefined),
      queryClient,
    );

    await waitFor(() => expect(queryClient.getQueryState(listed)?.isInvalidated).toBe(true));
  });

  it('keeps it and tries again when the server answers again', async () => {
    const saved: number[] = [];
    let reachable = false;
    disk.held = heldPosition();

    mounted(
      fakeClient(async (_itemId, positionMs) => {
        if (!reachable) {
          throw new TypeError('network request failed');
        }
        saved.push(positionMs);
      }),
    );
    await waitFor(() => expect(queued()).toMatchObject([{ attempts: 1 }]));
    onlineManager.setOnline(false);
    reachable = true;
    act(() => onlineManager.setOnline(true));

    await waitFor(() => expect(saved).toEqual([900_000]));
    await waitFor(() => expect(queued()).toEqual([]));
  });
});

describe('a screen with no provider above it', () => {
  it('holds nothing rather than throwing', async () => {
    const { result } = renderHook(() => useProgressQueue());

    expect(() => result.current.remember(POSITION)).not.toThrow();
    expect(() => result.current.settle(ITEM)).not.toThrow();
    expect(await result.current.held(ITEM)).toBeNull();
    expect(queued()).toEqual([]);
  });
});
