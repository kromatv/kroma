// @vitest-environment jsdom
import { DeviceId, type KromaClient } from '@kromatv/client';
import type { CastReceiver } from '@kromatv/client/cast';
import { ItemId, MediaItem } from '@kromatv/client/media';
import { fakeClient } from '@kromatv/client/test';
import type { GoogleCastBridge, GoogleCastLoad, GoogleCastSnapshot } from '@kromatv/core';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CastProvider, useCast } from './cast';

const events = vi.hoisted(() => {
  const opened: { onOpen?: () => void } = {};
  return { connect: vi.fn(), close: vi.fn(), send: vi.fn(), opened };
});

vi.mock('@kromatv/client/events', async (real) => {
  const actual = await real<typeof import('@kromatv/client/events')>();
  return {
    ...actual,
    KromaEvents: class {
      constructor(_url: string, opts: { onOpen?: () => void }) {
        events.opened.onOpen = opts.onOpen;
      }
      connect = events.connect;
      close = events.close;
      send = events.send;
    },
  };
});

const CHOOSER = DeviceId.parse('googlecast.browser');
const SALON_TV = DeviceId.parse('tv-salon-01');
const FILM = ItemId.parse('it1');
const SALON = { id: 'chromecast-1', name: 'Salon', model: null };

const kromaTv: CastReceiver = {
  id: SALON_TV,
  name: 'Apple TV',
  platform: 'tvos',
  username: 'Salon',
  network: 'LAN',
  controllers: [],
  asleep: false,
};

const film = MediaItem.parse({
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
  subtitles: [],
  files: [],
});

function fakeBridge(initial: Partial<GoogleCastSnapshot> = {}) {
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
  const bridge = {
    snapshot: () => snapshot,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    connect: vi.fn((_deviceId?: string) => {
      set({ connected: SALON });
      return Promise.resolve(true);
    }),
    end: vi.fn(() => Promise.resolve(set({ connected: null, media: null }))),
    load: vi.fn((_request: GoogleCastLoad) => Promise.resolve()),
    play: vi.fn(() => Promise.resolve()),
    pause: vi.fn(() => Promise.resolve()),
    seek: vi.fn((_positionSec: number) => Promise.resolve()),
    setActiveTracks: vi.fn((_ids: number[]) => Promise.resolve()),
  } satisfies GoogleCastBridge;
  return { bridge, set };
}

function castClient(kroma: CastReceiver[] = []) {
  return fakeClient({
    cast: { receivers: vi.fn(async () => kroma), command: vi.fn(async () => 1) },
    media: {
      item: vi.fn(async () => film),
      streamUrl: (id: ItemId) => `/api/items/${id}/stream?t=T`,
      subtitleUrl: (id: ItemId, index: number) => `/api/items/${id}/subtitles/${index}.vtt`,
      artwork: { backdropFor: () => null, resolve: () => null },
    },
    playback: {
      save: vi.fn(async () => ({ watched: false })),
      nextEpisode: vi.fn(async () => null),
    },
  });
}

function mount(client: KromaClient, bridge?: GoogleCastBridge) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <CastProvider client={client} enabled deviceName="Chrome" googleCast={bridge}>
      {children}
    </CastProvider>
  );
  return renderHook(() => useCast(), { wrapper });
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
});
afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe('the Google Cast rows', () => {
  it('shows the cast control for a Google Cast device with no KROMA television', async () => {
    const { result } = mount(castClient(), fakeBridge().bridge);

    await waitFor(() => expect(result.current.receivers.map((r) => r.id)).toEqual([CHOOSER]));
    expect(result.current.receivers[0]?.name).toBe('Google Cast');
    expect(result.current.available).toBe(true);
  });

  it('lists them after the KROMA televisions', async () => {
    const { result } = mount(castClient([kromaTv]), fakeBridge().bridge);

    await waitFor(() => expect(result.current.receivers).toHaveLength(2));
    expect(result.current.receivers.map((r) => r.id)).toEqual([SALON_TV, CHOOSER]);
  });

  it('lists none while no device is in reach', async () => {
    const client = castClient();
    const { result } = mount(client, fakeBridge({ available: false }).bridge);

    await waitFor(() => expect(client.cast.receivers).toHaveBeenCalled());
    expect(result.current.receivers).toEqual([]);
    expect(result.current.available).toBe(false);
  });
});

describe('choosing a Google Cast device', () => {
  it('asks the browser inside the press and drives the device once a session opens', async () => {
    const { bridge } = fakeBridge();
    const { result } = mount(castClient(), bridge);
    await waitFor(() => expect(result.current.available).toBe(true));

    act(() => result.current.select(CHOOSER));

    expect(bridge.connect).toHaveBeenCalledOnce();
    await waitFor(() => expect(result.current.active?.name).toBe('Salon'));
  });

  it('stays on this device when the chooser closes with nothing picked', async () => {
    const { bridge } = fakeBridge();
    bridge.connect.mockResolvedValue(false);
    const { result } = mount(castClient(), bridge);
    await waitFor(() => expect(result.current.available).toBe(true));

    let failure: unknown;
    await act(async () => {
      failure = await result.current.playOn(CHOOSER, FILM);
    });

    expect(failure).toBe('cast.notChosen');
    expect(result.current.active).toBeNull();
    expect(result.current.error).toBeNull();
    expect(bridge.load).not.toHaveBeenCalled();
  });

  it('lets a KROMA television go when it moves to a Google Cast device', async () => {
    const { bridge } = fakeBridge();
    const { result } = mount(castClient([kromaTv]), bridge);
    await waitFor(() => expect(result.current.receivers).toHaveLength(2));
    act(() => result.current.select(SALON_TV));
    events.send.mockClear();

    await act(async () => result.current.select(CHOOSER));

    expect(events.send).toHaveBeenCalledWith({ type: 'cast.release' });
    expect(result.current.active?.id).toBe(CHOOSER);
  });

  it('stops driving the device once its session ends', async () => {
    const { bridge, set } = fakeBridge();
    const { result } = mount(castClient(), bridge);
    await waitFor(() => expect(result.current.available).toBe(true));
    await act(async () => result.current.select(CHOOSER));
    await waitFor(() => expect(result.current.active).not.toBeNull());

    act(() => set({ connected: null }));

    expect(result.current.active).toBeNull();
  });
});

describe('casting to a Google Cast device', () => {
  it('loads the title with a URL the TV can fetch and shows it on the row', async () => {
    const { bridge } = fakeBridge();
    const { result } = mount(castClient(), bridge);
    await waitFor(() => expect(result.current.available).toBe(true));

    let failure: unknown;
    await act(async () => {
      failure = await result.current.playOn(CHOOSER, FILM, { positionMs: 30_000 });
    });

    expect(failure).toBeNull();
    expect(bridge.load.mock.lastCall?.[0].url).toMatch(/^https?:\/\/.+\/api\/items\/it1\/stream/);
    expect(result.current.active?.nowPlaying?.item.id).toBe(FILM);
    expect(result.current.position()).toBe(30_000);
  });

  it('sends the remote to the device rather than to the server', async () => {
    const { bridge } = fakeBridge();
    const client = castClient();
    const { result } = mount(client, bridge);
    await waitFor(() => expect(result.current.available).toBe(true));
    await act(async () => {
      await result.current.playOn(CHOOSER, FILM);
    });

    await act(async () => {
      await result.current.send({ type: 'pause' });
    });

    expect(bridge.pause).toHaveBeenCalled();
    expect(client.cast.command).not.toHaveBeenCalled();
  });

  it('never names a Google Cast device on the event socket when it opens again', async () => {
    const { result } = mount(castClient(), fakeBridge().bridge);
    await waitFor(() => expect(result.current.available).toBe(true));
    await act(async () => result.current.select(CHOOSER));
    events.send.mockClear();

    act(() => events.opened.onOpen?.());

    expect(events.send).not.toHaveBeenCalled();
  });
});

describe('the KROMA televisions beside them', () => {
  it('still take their orders from the server', async () => {
    const { bridge } = fakeBridge();
    const client = castClient([kromaTv]);
    const { result } = mount(client, bridge);
    await waitFor(() => expect(result.current.receivers).toHaveLength(2));
    act(() => result.current.select(SALON_TV));

    await act(async () => {
      await result.current.send({ type: 'pause' });
    });

    expect(client.cast.command).toHaveBeenCalledWith(SALON_TV, { type: 'pause' });
    expect(bridge.pause).not.toHaveBeenCalled();
    expect(bridge.connect).not.toHaveBeenCalled();
  });

  it('list alone when the shell has no Google Cast sender', async () => {
    const { result } = mount(castClient([kromaTv]));

    await waitFor(() => expect(result.current.receivers.map((r) => r.id)).toEqual([SALON_TV]));
  });
});
