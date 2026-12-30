import type { KromaClient } from '@kromatv/client';
import type { MediaItem } from '@kromatv/client/media';
import { fakeClient } from '@kromatv/client/test';
import { act, renderHook as renderOwnedHook } from '@testing-library/react';
import { vi } from 'vitest';

type Listener = (payload: never) => void;

const make = () => {
  const listeners = new Map<string, Set<Listener>>();
  const player = {
    playing: false,
    duration: 7200,
    currentTime: 0,
    muted: false,
    playbackRate: 1,
    timeUpdateEventInterval: 0,
    staysActiveInBackground: false,
    showNowPlayingNotification: false,
    availableAudioTracks: [] as unknown[],
    audioTrack: null as unknown,
    play: vi.fn(() => {
      player.playing = true;
    }),
    pause: vi.fn(),
    replaceAsync: vi.fn((_source: unknown): Promise<void> => Promise.resolve()),
    addListener: (type: string, fn: Listener) => {
      let set = listeners.get(type);
      if (!set) {
        set = new Set();
        listeners.set(type, set);
      }
      set.add(fn);
      return {
        remove: () => {
          set?.delete(fn);
        },
      };
    },
    emit: (type: string, payload: unknown) => {
      for (const fn of listeners.get(type) ?? []) {
        (fn as (p: unknown) => void)(payload);
      }
    },
  };
  return player;
};

const native = (() => {
  const box = { current: make() };
  return { box, queue: [] as ReturnType<typeof make>[], make, fresh: () => (box.current = make()) };
})();
export const P = native;

vi.doMock('expo-video', async () => {
  const { useState } = await import('react');
  return {
    useVideoPlayer: (_source: unknown, setup?: (p: unknown) => void) => {
      const [instance] = useState(() => {
        const created = native.queue.shift() ?? native.box.current;
        setup?.(created);
        return created;
      });
      return instance;
    },
  };
});

/** The track of every title that these phones cannot play as it is. */
export const CONVERTED = 3;

vi.doMock('#mobile/player/caps', () => ({
  opensAsFile: () => true,
  soundNeedsAac: (_item: MediaItem, audioIndex: number) => audioIndex === CONVERTED,
  mobileVideoCodecs: () => ['hevc', 'h264'],
  streamingVideoCodecs: () => ['hevc', 'h264', 'av1'],
  downloadCopyCodecs: () => ['aac', 'ac3', 'eac3'],
}));

const { useKromaEngine } = await import('./index');
export const { useClipEngine } = await import('../clip/use-clip-engine.hook');
import { PlaybackOwnerProvider } from '../playback-owner';

export function renderHook<T>(callback: () => T) {
  return renderOwnedHook(callback, { wrapper: PlaybackOwnerProvider });
}

export const ITEM = {
  id: 'itm_1',
  title: 'A film',
  durationMs: 7_200_000,
  metadata: { title: 'A film' },
} as unknown as MediaItem;

export const CLIENT = fakeClient({
  media: {
    streamUrl: (id) => `stream://${id}`,
    hlsMasterUrl: (id, _aac, anchor) => `hls://${id}@${anchor}`,
    artwork: { resolve: () => null },
  },
});

export function open(startSec = 0) {
  return renderHook(() => useFixtureEngine(CLIENT, ITEM, startSec));
}

export const player = () => P.box.current;

export async function reachReady() {
  await act(() => Promise.resolve(player().emit('statusChange', { status: 'readyToPlay' })));
}

export async function playFor(sec: number) {
  await act(() =>
    Promise.resolve(player().emit('timeUpdate', { currentTime: sec, bufferedPosition: sec + 40 })),
  );
}

type FixtureRequest = [
  client: KromaClient,
  item: MediaItem,
  startSec: number,
  localUri?: string,
  audioIndex?: number,
  subtitle?: string | null,
];

export function useFixtureEngine(...request: FixtureRequest) {
  const [client, item, startSec, localUri, audioIndex, subtitle] = request;
  return useKromaEngine({ client, item, startSec, localUri, audioIndex, subtitle });
}

export function resetEngineFixture() {
  P.fresh();
  P.queue.length = 0;
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.resolve({ headers: { get: () => '900' } })),
  );
}
