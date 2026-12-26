import type { KromaClient } from '@kromatv/client';
import type { MediaItem } from '@kromatv/client/media';
import { fakeClient, mediaItem } from '@kromatv/client/test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { deferred } from '#mobile/lib/deferred.fixture';
import type { DownloadEntry } from '../store';
import type { AheadPlan } from './plan';

const GB = 1024 ** 3;

interface Phone {
  network: { type?: string };
  path: string;
  reachable: boolean;
  onScreen: boolean;
  free: number;
}

const phone = vi.hoisted((): Phone => ({
  network: { type: 'WIFI' },
  path: '/',
  reachable: true,
  onScreen: true,
  free: 0,
}));
const downloads = vi.hoisted(() => ({
  entries: new Array<unknown>(),
  loaded: true,
  downloading: new Array<unknown>(),
  paused: new Array<unknown>(),
  queuedItems: new Array<unknown>(),
  ahead: { room: 10, taken: new Array<string>(), follow: vi.fn(), standAside: vi.fn() },
}));
const titlesAhead = vi.hoisted(() => vi.fn());

vi.mock('expo-network', () => ({
  NetworkStateType: { WIFI: 'WIFI', ETHERNET: 'ETHERNET', CELLULAR: 'CELLULAR' },
  useNetworkState: () => phone.network,
}));
vi.mock('expo-router', () => ({ usePathname: () => phone.path }));
vi.mock('expo-file-system/legacy', () => ({ getFreeDiskStorageAsync: async () => phone.free }));
vi.mock('#mobile/lib/offline/offline', () => ({
  useServerReachable: () => phone.reachable,
  useKeptReadsReady: () => true,
}));
vi.mock('#mobile/lib/on-screen.hook', () => ({ useOnScreen: () => phone.onScreen }));
vi.mock('#mobile/lib/quiet', () => ({ onceQuiet: async () => undefined }));
vi.mock('../downloads', () => ({ useDownloads: () => downloads }));
vi.mock('./titles', () => ({ titlesAhead }));

const { useKeepAhead } = await import('./keep-ahead.hook');

const sized = (id: string, gigabytes: number): MediaItem =>
  mediaItem(id, {
    files: [{ ...mediaItem(id), id: `${id}_file`, size: gigabytes * GB, probed: true }],
  });

const entry = (id: string, gigabytes: number): DownloadEntry => ({
  itemId: id,
  item: sized(id, gigabytes),
  fileUri: `file:///docs/${id}.mp4`,
  posterUrl: null,
  backdropUrl: null,
  sizeBytes: gigabytes * GB,
  downloadedAt: '2026-01-01T00:00:00Z',
});

const queries = new QueryClient();
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={queries}>{children}</QueryClientProvider>
);

const client: KromaClient = fakeClient({});

const settled = () => act(async () => void (await new Promise((done) => setTimeout(done))));

async function opened() {
  const view = renderHook(({ session }) => useKeepAhead(session), {
    wrapper,
    initialProps: { session: client },
  });
  await settled();
  return view;
}

const plans = (): AheadPlan[] => downloads.ahead.follow.mock.calls.map(([plan]) => plan);
const taken = () => plans().map(({ take }) => take.map(({ id }) => id));

beforeEach(() => {
  Object.assign(phone, { path: '/', reachable: true, onScreen: true, free: 100 * GB });
  phone.network = { type: 'WIFI' };
  Object.assign(downloads, {
    entries: [],
    loaded: true,
    downloading: [],
    paused: [],
    queuedItems: [],
  });
  Object.assign(downloads.ahead, { room: 10, taken: [] });
  titlesAhead.mockResolvedValue([sized('a', 4), sized('b', 4), sized('c', 4)]);
});

describe('useKeepAhead', () => {
  it('takes what comes next, as far as the room goes', async () => {
    await opened();

    expect(taken()).toEqual([['a', 'b']]);
  });

  it('takes less on a phone that is nearly full', async () => {
    phone.free = 7 * GB;

    await opened();

    expect(taken()).toEqual([['a']]);
  });

  it('gives back what was watched', async () => {
    downloads.entries = [entry('seen', 3), entry('a', 4)];
    downloads.ahead.taken = ['seen', 'a'];

    await opened();

    expect(plans()[0]?.drop.map(({ itemId }) => itemId)).toEqual(['seen']);
    expect(taken()).toEqual([['b']]);
  });

  it.each([
    ['on mobile data', () => (phone.network = { type: 'CELLULAR' })],
    ['before the network is known', () => (phone.network = { type: undefined })],
    ['behind the player', () => (phone.path = '/player/a')],
    ['with its server out of reach', () => (phone.reachable = false)],
    ['with the app in the background', () => (phone.onScreen = false)],
    ['before the downloads were read', () => (downloads.loaded = false)],
    ['with a title on its way', () => (downloads.downloading = [{ item: sized('x', 1) }])],
    ['with a title paused', () => (downloads.paused = [{ item: sized('x', 1) }])],
    ['with a title waiting', () => (downloads.queuedItems = [sized('x', 1)])],
    ['with no room given', () => (downloads.ahead.room = 0)],
  ])('looks for nothing %s', async (_when, set) => {
    set();

    await opened();

    expect(titlesAhead).not.toHaveBeenCalled();
    expect(downloads.ahead.standAside).not.toHaveBeenCalled();
  });

  it('looks again after the player, on the way back to the app and for another account', async () => {
    const view = await opened();
    const again = async (change: () => void) => {
      change();
      view.rerender({ session: client });
      await settled();
    };

    await again(() => (phone.path = '/player/a'));
    await again(() => (phone.path = '/'));
    await again(() => (phone.onScreen = false));
    await again(() => (phone.onScreen = true));
    view.rerender({ session: fakeClient({}) });
    await settled();

    expect(titlesAhead).toHaveBeenCalledTimes(4);
  });

  it('drops an answer that comes too late to be of use', async () => {
    const answer = deferred<MediaItem[]>();
    titlesAhead.mockReturnValue(answer.promise);
    const view = await opened();

    downloads.queuedItems = [sized('x', 1)];
    view.rerender({ session: client });
    answer.resolve([sized('a', 4)]);
    await settled();

    expect(downloads.ahead.follow).not.toHaveBeenCalled();
  });

  it('changes nothing when the server does not say what comes next', async () => {
    titlesAhead.mockRejectedValue(new Error('down'));

    await opened();

    expect(downloads.ahead.follow).not.toHaveBeenCalled();
  });

  it.each([
    ['Wi-Fi is gone', () => (phone.network = { type: 'CELLULAR' })],
    ['a film plays', () => (phone.path = '/player/x')],
  ])('stands aside with a title on its way when %s', async (_when, set) => {
    downloads.ahead.taken = ['a'];
    downloads.downloading = [{ item: sized('a', 4) }];
    const view = await opened();

    set();
    view.rerender({ session: client });

    expect(downloads.ahead.standAside).toHaveBeenCalledOnce();
  });

  it('leaves the titles downloaded by hand on their way', async () => {
    downloads.downloading = [{ item: sized('mine', 4) }];
    phone.network = { type: 'CELLULAR' };

    await opened();

    expect(downloads.ahead.standAside).not.toHaveBeenCalled();
  });
});
