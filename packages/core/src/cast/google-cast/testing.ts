import type { KromaClient } from '@kromatv/client';
import { type ItemId, MediaItem } from '@kromatv/client/media';
import { type PartialClient, fakeClient } from '@kromatv/client/test';
import type { Translate } from '@kromatv/i18n';
import { vi } from 'vitest';
import type { z } from 'zod';
import type {
  GoogleCastBridge,
  GoogleCastLoad,
  GoogleCastMediaStatus,
  GoogleCastSnapshot,
} from './bridge';

/** Answers every key with itself. */
export const keyOnly: Translate = (key: string, _vars?: unknown) => key;

/** A title as the catalog sends it: a 100 s H.264 film in an MP4 with one AAC
 *  track and an English SRT, unless `over` says otherwise. */
export function castItem(over: Partial<z.input<typeof MediaItem>> = {}): MediaItem {
  return MediaItem.parse({
    id: 'it1',
    title: 'Dune',
    kind: 'movie',
    year: 2021,
    library: 'lib',
    video: { codec: 'h264', width: 1920, height: 1080, hdr: false, bitDepth: 8 },
    addedAt: '2026-01-01T00:00:00Z',
    metadata: null,
    showId: null,
    showTitle: null,
    season: null,
    episode: null,
    episodeEnd: null,
    episodeTitle: null,
    container: 'mp4',
    durationMs: 100_000,
    relPath: null,
    audio: null,
    audioTracks: [{ index: 1, codec: 'aac', channels: 2, language: 'eng', default: true }],
    subtitles: [{ language: 'eng', codec: 'subrip' }],
    files: [],
    ...over,
  });
}

/** A report from the TV about the title `itemId`. */
export function mediaStatus(over: Partial<GoogleCastMediaStatus> = {}): GoogleCastMediaStatus {
  return {
    itemId: 'it1',
    state: 'playing',
    idleReason: null,
    positionSec: 0,
    durationSec: null,
    tracks: [],
    activeTrackIds: [],
    ...over,
  };
}

const DEVICE = { id: 'chromecast-1', name: 'Salon', model: null };

function orders(set: (change: Partial<GoogleCastSnapshot>) => void) {
  return {
    connect: vi.fn((_deviceId?: string) => {
      set({ connected: DEVICE });
      return Promise.resolve(true);
    }),
    end: vi.fn(() => {
      set({ connected: null, media: null });
      return Promise.resolve();
    }),
    load: vi.fn((request: GoogleCastLoad) => {
      const { itemId, startSec } = request;
      set({ media: mediaStatus({ itemId, state: 'buffering', positionSec: startSec }) });
      return Promise.resolve();
    }),
    play: vi.fn(() => Promise.resolve()),
    pause: vi.fn(() => Promise.resolve()),
    seek: vi.fn((_positionSec: number) => Promise.resolve()),
    setActiveTracks: vi.fn((_ids: number[]) => Promise.resolve()),
  };
}

/** A bridge whose snapshot a test sets, recording every order it is given.
 *  `connect` opens a session with `Salon` unless told otherwise. */
export function fakeBridge(initial: Partial<GoogleCastSnapshot> = {}) {
  let snapshot: GoogleCastSnapshot = {
    available: true,
    devices: [],
    connected: null,
    media: null,
    ...initial,
  };
  const listeners = new Set<() => void>();
  const set = (change: Partial<GoogleCastSnapshot>) => {
    snapshot = { ...snapshot, ...change };
    for (const listener of listeners) {
      listener();
    }
  };
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };
  const bridge = { snapshot: () => snapshot, subscribe, ...orders(set) } satisfies GoogleCastBridge;
  return { bridge, set };
}

type MasterArgs = Parameters<KromaClient['media']['hlsMasterUrl']>;

function masterUrl(...[id, aac, startSec = 0, audio = 0, declaration = {}]: MasterArgs): string {
  const subtitle = declaration.subtitle === undefined ? '' : `&subtitle=${declaration.subtitle}`;
  const video = (declaration.videoCodecs ?? []).join(',');
  const frame = declaration.maxFrame ? `&maxw=${declaration.maxFrame.width}` : '';
  const mode = aac ? 'aac' : 'copy';
  return `/api/items/${id}/hls/${mode}/${startSec}/${audio}/index.m3u8?video=${video}${frame}&t=T${subtitle}`;
}

/** A client whose media URLs are relative, as a browser's are, and whose
 *  catalog answers `items`. */
export function castClient(
  items: MediaItem[] = [castItem()],
  over: PartialClient = {},
): KromaClient {
  return fakeClient({
    media: {
      item: vi.fn((id: ItemId) => {
        const found = items.find((item) => item.id === id);
        return found ? Promise.resolve(found) : Promise.reject(new Error('missing'));
      }),
      streamUrl: (id: ItemId) => `/api/items/${id}/stream?t=T`,
      hlsMasterUrl: masterUrl,
      subtitleUrl: (id: ItemId, index: number) => `/api/items/${id}/subtitles/${index}.vtt?t=T`,
      artwork: { backdropFor: () => null, resolve: () => null },
    },
    playback: {
      save: vi.fn(() => Promise.resolve({ watched: false })),
      nextEpisode: vi.fn(() => Promise.resolve(null)),
    },
    ...over,
  });
}

/** Resolves a URL against the page a browser test stands on. */
export const onPage = (url: string): string => new URL(url, 'https://kroma.example/').href;
