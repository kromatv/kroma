import type { PreparedDownload } from '@kromatv/client/media';
import { fakeClient } from '@kromatv/client/test';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { Alert } from 'react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { movie } from './media-item.fixture';
import type { TransferOrder } from './transfer-order';

vi.mock('expo-file-system/legacy', () => ({
  documentDirectory: 'file:///docs/',
  makeDirectoryAsync: async () => undefined,
  readAsStringAsync: async () => '[]',
  writeAsStringAsync: async () => undefined,
  readDirectoryAsync: async () => [],
}));
vi.mock('@kesha-antonov/react-native-background-downloader', () => ({
  setConfig: () => undefined,
  getExistingDownloadTasks: async () => [],
}));
vi.mock('expo-network', () => ({
  getNetworkStateAsync: async () => ({ type: 'WIFI' }),
  addNetworkStateListener: () => ({ remove: () => undefined }),
}));

const translate = vi.hoisted(() => (key: string) => key);
const atOnce = vi.hoisted(() => (then: () => void) => then());
vi.mock('#mobile/lib/i18n', () => ({ useT: () => translate }));
vi.mock('#mobile/lib/session', () => ({ useSession: () => ({ user: null }) }));
vi.mock('#mobile/lib/notifications/use-download-prompt.hook', () => ({
  useDownloadPrompt: () => atOnce,
}));

const server = vi.hoisted(() => ({
  offer: vi.fn<() => Promise<{ offered: true } | null>>(),
  answer: vi.fn<() => Promise<PreparedDownload>>(),
  runTransfer: vi.fn<(client: unknown, order: TransferOrder) => Promise<never>>(),
}));
vi.mock('./smaller/offer', () => ({ smallerOffer: server.offer }));
vi.mock('./transfer', () => ({ runTransfer: server.runTransfer }));
vi.mock('./transfer-order', () => ({
  askToPrepare: server.answer,
  prepareAhead: () => undefined,
}));

const { DownloadsProvider, useDownloads } = await import('./downloads');
const { ASKS_SIZE } = await import('./smaller/size-asked');

const MINUTE = 60_000;
const ANN = { serverUrl: 'https://attic', userId: 'ann', kids: false };
const film = { ...movie([]), container: 'mkv' };

const giveUpSmall = vi.fn(async () => undefined);
const client = fakeClient({ media: { download: { giveUpSmall } } });

const wrapper = ({ children }: { children: ReactNode }) => (
  <DownloadsProvider client={client} account={ANN}>
    {children}
  </DownloadsProvider>
);

const pass = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

async function chosen(button: 'offline.downloadNow' | 'offline.smallerLater') {
  const view = renderHook(() => useDownloads(), { wrapper });
  await pass(0);
  await act(async () => view.result.current.choose(film));
  const buttons = vi.mocked(Alert.alert).mock.calls.at(-1)?.[2] ?? [];
  await act(async () => buttons.find((shown) => shown.text === button)?.onPress?.());
  return view.result;
}

const orders = () => server.runTransfer.mock.calls.map(([, order]) => order.size ?? 'full');

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  localStorage.setItem(ASKS_SIZE, '1');
  server.offer.mockResolvedValue({ offered: true });
  server.answer.mockResolvedValue({ status: 'waiting', progress: 0.2 });
  server.runTransfer.mockReturnValue(new Promise(() => undefined));
});

describe('the size a title is downloaded in', () => {
  it('is the full one, at once, when the viewer takes it', async () => {
    const downloads = await chosen('offline.downloadNow');

    expect(orders()).toEqual(['full']);
    expect(downloads.current.stateFor(film.id)).toEqual({ status: 'downloading', progress: 0 });
  });

  it('is the smaller one once the server made it, asked about once a minute until then', async () => {
    const downloads = await chosen('offline.smallerLater');
    const waiting = downloads.current.stateFor(film.id);
    await pass(MINUTE);
    await pass(MINUTE);
    const asked = server.answer.mock.calls.length;
    const before = orders();

    server.answer.mockResolvedValue({ status: 'ready', bytes: 1 });
    await pass(MINUTE);

    expect(waiting).toEqual({ status: 'waiting', progress: 0.2 });
    expect([asked, before]).toEqual([3, []]);
    expect(orders()).toEqual(['small']);
    expect(downloads.current.stateFor(film.id)).toEqual({ status: 'downloading', progress: 0 });
  });

  it('goes back to the full one when the viewer stops waiting', async () => {
    const downloads = await chosen('offline.smallerLater');

    await act(async () => downloads.current.start(film));

    expect(orders()).toEqual(['full']);
    expect(giveUpSmall).toHaveBeenCalledExactlyOnceWith(film.id);
  });

  it('is asked for no more once the viewer cancels', async () => {
    const downloads = await chosen('offline.smallerLater');

    await act(async () => downloads.current.cancel(film.id));
    await pass(MINUTE);

    expect(downloads.current.stateFor(film.id)).toEqual({ status: 'none' });
    expect(server.answer).toHaveBeenCalledTimes(1);
    expect(orders()).toEqual([]);
  });
});
