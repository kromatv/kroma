import type { KromaClient } from '@kromatv/client';
import type { FlagValues } from '@kromatv/client/flags';
import { MediaItem } from '@kromatv/client/media';
import { fakeClient } from '@kromatv/client/test';
import { FlagsProvider } from '@kromatv/core/react';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { vi } from 'vitest';
import type { lanesLeft } from './lanes/lanes-left';
import { movie } from './media-item.fixture';
import type { DownloadAccount } from './owners';
import type { DownloadEntry } from './store';
import type { adoptTransfer, runTransfer } from './transfer';
import type { prepareAhead, transferMetaOf } from './transfer-order';
import type { TransferHooks } from './transfer-hooks';

/** What the queue asks of the disk, the server, the platform and the viewer, in
 * the order it asks. */
export const trail: string[] = [];

export const ids = (items: MediaItem[]) => items.map((item) => item.id);

const note = (what: string, noted: readonly string[]) => {
  trail.push(`${what} [${noted.join(' ')}]`);
  return Promise.resolve();
};

vi.doMock('expo-file-system/legacy', () => ({
  documentDirectory: 'file:///docs/',
  makeDirectoryAsync: vi.fn(() => Promise.resolve()),
  readAsStringAsync: vi.fn(() => Promise.resolve('[]')),
  writeAsStringAsync: vi.fn(() => Promise.resolve()),
  readDirectoryAsync: vi.fn(() => Promise.resolve([])),
  getInfoAsync: vi.fn(() => Promise.resolve({ exists: false })),
  deleteAsync: vi.fn(() => Promise.resolve()),
  downloadAsync: vi.fn(() => Promise.resolve({ status: 200, mimeType: 'image/webp' })),
  FileSystemSessionType: { BACKGROUND: 0, FOREGROUND: 1 },
}));

export const downloader = {
  setConfig: vi.fn(),
  getExistingDownloadTasks: vi.fn<() => Promise<unknown[]>>(),
  createDownloadTask: vi.fn(),
  completeHandler: vi.fn((taskId: string) => {
    trail.push(`hand back the wake of ${taskId}`);
  }),
};
vi.doMock('@kesha-antonov/react-native-background-downloader', () => downloader);

export const backup = { leaveOutOfBackup: vi.fn((_uris: string[]) => Promise.resolve()) };
vi.doMock('../../../modules/phone-backup', () => backup);

/** What the phone does of a `.kmov`, and the entries it was asked to complete. */
export const filmFiles = {
  played: false,
  packAll: vi.fn<(entries: readonly DownloadEntry[]) => Promise<void>>(() => Promise.resolve()),
};
vi.doMock('../../../modules/film-file', () => ({
  get keepsFilmFiles() {
    return filmFiles.played;
  },
}));
vi.doMock('./kmov/pack-all', () => ({ packAll: filmFiles.packAll }));

export const network: { listener: ((state: { isConnected: boolean }) => void) | null } = {
  listener: null,
};
vi.doMock('expo-network', () => ({
  getNetworkStateAsync: () => Promise.resolve({ type: 'WIFI' }),
  addNetworkStateListener: (fn: (state: { isConnected: boolean }) => void) => {
    network.listener = fn;
    return {
      remove: () => {
        network.listener = null;
      },
    };
  },
}));

const translate = (key: string) => key;
vi.doMock('#mobile/lib/i18n', () => ({ useT: () => translate }));
vi.doMock('#mobile/lib/session', () => ({
  useSession: () => ({
    serverUrl: session.account?.serverUrl ?? null,
    user: session.account && { id: session.account.userId },
  }),
}));

export const prompt = vi.fn((then: () => void) => then());
vi.doMock('#mobile/lib/notifications/use-download-prompt.hook', () => ({
  useDownloadPrompt: () => prompt,
}));

export const alert = vi.fn((title: string, message: string) => {
  trail.push(`alert ${title}: ${message}`);
});
vi.doMock('react-native', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  Alert: { alert },
}));

export const store = {
  readIndex: vi.fn<() => Promise<DownloadEntry[]>>(),
  readWanted: vi.fn<() => Promise<MediaItem[]>>(),
  readPaused: vi.fn<() => Promise<string[]>>(),
  writeIndex: vi.fn((entries: DownloadEntry[]) =>
    note(
      'index',
      entries.map(({ itemId }) => itemId),
    ),
  ),
  writeWanted: vi.fn((items: MediaItem[]) => note('wanted', ids(items))),
  writePaused: vi.fn((paused: string[]) => note('paused', paused)),
  sweepOrphans: vi.fn((_entries: DownloadEntry[], live: string[]) => note('sweep', live)),
  deleteEntryFiles: vi.fn((_entry: DownloadEntry) => Promise.resolve()),
  deletedOutside: vi.fn((_entries: readonly DownloadEntry[]) => Promise.resolve<string[]>([])),
};
vi.doMock('./store', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  ...store,
}));

export const transfer = {
  runTransfer: vi.fn<typeof runTransfer>(),
  adoptTransfer: vi.fn<typeof adoptTransfer>(),
};
vi.doMock('./transfer', () => transfer);

export const order = {
  transferMetaOf: vi.fn<typeof transferMetaOf>(),
  prepareAhead: vi.fn<typeof prepareAhead>((_client, { item }) => {
    trail.push(`prepare ${item.id}`);
  }),
};
vi.doMock('./transfer-order', () => order);

export const lanes = { lanesLeft: vi.fn<typeof lanesLeft>() };
vi.doMock('./lanes/lanes-left', () => lanes);

const { DownloadsProvider, useDownloads } = await import('./index');

interface Pending {
  hooks: TransferHooks;
  settle: (entry: DownloadEntry) => void;
  fail: (error: unknown) => void;
}

const pending = new Map<string, Pending>();

const park = (what: string, id: string, hooks: TransferHooks) =>
  new Promise<DownloadEntry>((settle, fail) => {
    trail.push(`${what} ${id}`);
    pending.set(id, { hooks, settle, fail });
  });

/** The transfer of `id` that runs now, for a test to move along. */
export function running(id: string): Pending {
  const held = pending.get(id);
  if (!held) {
    throw new Error(`no transfer of ${id} ever started`);
  }
  return held;
}

const film = movie([]);

export const media = (id: string): MediaItem =>
  MediaItem.parse({
    ...film,
    id,
    title: id,
    files: [{ ...film, id: `${id}_file`, size: 1024, probed: true }],
  });

export const entryFor = (id: string): DownloadEntry => ({
  itemId: id,
  item: media(id),
  fileUri: `file:///docs/${id}.mp4`,
  posterUrl: null,
  backdropUrl: null,
  sizeBytes: 1024,
  downloadedAt: '2026-01-01T00:00:00Z',
});

export function owned(id: string, ...userIds: string[]): DownloadEntry {
  return {
    ...entryFor(id),
    owners: userIds.map((userId) => ({ serverUrl: 'https://attic', userId })),
  };
}

export const platformTask = (
  id: string,
  state: string,
  [bytesDownloaded, bytesTotal]: [number, number],
) => ({
  id,
  state,
  bytesDownloaded,
  bytesTotal,
  stop: vi.fn(() => Promise.resolve()),
  resume: vi.fn(() => Promise.resolve()),
  metadata: {},
});

export const handleSpy = () => ({
  cancel: vi.fn<() => void>(),
  pause: vi.fn<() => void>(() => {
    trail.push('pause the task');
  }),
  resume: vi.fn<() => void>(() => {
    trail.push('resume the task');
  }),
});

export const ADULT: DownloadAccount = { serverUrl: 'https://attic', userId: 'u1', kids: false };

export const session: {
  client: KromaClient | null;
  account: DownloadAccount | null;
  flags: FlagValues;
} = {
  client: fakeClient({}),
  account: ADULT,
  flags: {},
};

const wrapper = ({ children }: { children: ReactNode }) => (
  <FlagsProvider value={session.flags}>
    <DownloadsProvider client={session.client} account={session.account}>
      {children}
    </DownloadsProvider>
  </FlagsProvider>
);

export const flush = () =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });

export const mount = () => renderHook(() => useDownloads(), { wrapper });

export async function mounted() {
  const view = mount();
  await flush();
  await flush();
  return view;
}

/** Mounts the provider with these titles started, in order. */
export async function downloading(...started: string[]) {
  const view = await mounted();
  act(() => started.forEach((id) => view.result.current.start(media(id))));
  return view;
}

export async function finishes(id: string) {
  await act(async () => {
    running(id).settle(entryFor(id));
    await vi.advanceTimersByTimeAsync(0);
  });
}

export async function failsWith(id: string, error: Error) {
  await act(async () => {
    running(id).fail(error);
    await vi.advanceTimersByTimeAsync(0);
  });
}

export const transferred = () => transfer.runTransfer.mock.calls.map(([, { item }]) => item.id);

export function resetDownloads() {
  vi.useFakeTimers();
  pending.clear();
  trail.length = 0;
  session.client = fakeClient({});
  session.account = ADULT;
  session.flags = {};
  filmFiles.played = false;
  network.listener = null;
  store.readIndex.mockResolvedValue([]);
  store.readWanted.mockResolvedValue([]);
  store.readPaused.mockResolvedValue([]);
  downloader.getExistingDownloadTasks.mockResolvedValue([]);
  order.transferMetaOf.mockReturnValue(null);
  lanes.lanesLeft.mockResolvedValue([]);
  transfer.runTransfer.mockImplementation((_client, { item }, hooks) =>
    park('download', item.id, hooks),
  );
  transfer.adoptTransfer.mockImplementation((_client, { meta }, hooks) =>
    park('adopt', meta.item.id, hooks),
  );
}
