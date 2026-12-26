import { MediaItem, type ProgressEntry } from '@kromatv/client/media';
import { onlineManager } from '@tanstack/react-query';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import type { ReactNode, Ref } from 'react';
import { Alert } from 'react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DownloadingMode } from '#mobile/lib/downloads';
import { episodeOf, movie } from '#mobile/lib/downloads/media-item.fixture';
import type { DownloadEntry } from '#mobile/lib/downloads/store';
import {
  alertButton,
  holdAlerts,
  openScreen,
  resetSignedInPhone,
  signedInPhone,
} from './signed-in-phone.fixture';

interface Transfer {
  item: MediaItem;
  progress: number;
}

interface SwipeableProps {
  ref: Ref<{ close(): void }>;
  renderRightActions: (swiped: { value: number }) => ReactNode;
  children: ReactNode;
}

const held = vi.hoisted(() => {
  const entries: DownloadEntry[] = [];
  const downloading: (Transfer & { mode: DownloadingMode })[] = [];
  const paused: Transfer[] = [];
  const queuedItems: MediaItem[] = [];
  const waiting: { item: MediaItem; progress: number | null }[] = [];
  const disk = { free: 0, total: 0 };
  const leftAt: Record<string, ProgressEntry> = {};
  return {
    disk,
    leftAt,
    capacity: vi.fn(async () => disk.total),
    downloads: {
      entries,
      downloading,
      paused,
      queuedItems,
      waiting,
      ahead: { room: 0, taken: new Array<string>(), setRoom: vi.fn() },
      totalBytes: 0,
      start: vi.fn(),
      canDownload: () => true,
      stateFor: (id: string) => {
        const waited = held.downloads.waiting.find(({ item }) => item.id === id);
        return waited ? { status: 'waiting', progress: waited.progress } : { status: 'none' };
      },
      pause: vi.fn(),
      resume: vi.fn(),
      cancel: vi.fn(),
      remove: vi.fn(async () => undefined),
    },
    closed: vi.fn(),
  };
});

vi.mock('#mobile/components/kromie/page-kromie.component', () => ({
  PageKromie: ({ scene }: { scene: string }) => <p>{`a kromie, ${scene}`}</p>,
}));
vi.mock('expo-router', async () => (await import('./signed-in-phone.fixture')).routerStub);
vi.mock('expo-file-system/legacy', () => ({
  getFreeDiskStorageAsync: async () => held.disk.free,
  getTotalDiskCapacityAsync: held.capacity,
}));
vi.mock('react-native-gesture-handler/ReanimatedSwipeable', async () => {
  const { useImperativeHandle } = await import('react');
  function Swipeable({ ref, renderRightActions, children }: SwipeableProps) {
    useImperativeHandle(ref, () => ({ close: held.closed }));
    return (
      <>
        {children}
        {renderRightActions({ value: 1 })}
      </>
    );
  }
  return { default: Swipeable };
});
vi.mock('@gorhom/bottom-sheet', () => ({}));
vi.mock('#mobile/lib/i18n', async () => (await import('./signed-in-phone.fixture')).i18nStub);
vi.mock('#mobile/lib/session', () => ({ useClient: () => signedInPhone.client }));
vi.mock('#mobile/lib/downloads', () => ({ useDownloads: () => held.downloads }));
vi.mock('#mobile/lib/progress', () => ({ useLeftAt: (id: string) => held.leftAt[id] }));
vi.mock('#mobile/components/clear-watched-action.hook', () => ({
  useClearWatchedAction: () => null,
}));

const { default: Downloads } = await import('../app/(app)/downloads');

const GB = 2 ** 30;
const HEAT = MediaItem.parse({ ...movie([]), durationMs: 10_200_000 });
const DUNDIES = episodeOf('office');

const kept = (item: MediaItem, over: Partial<DownloadEntry> = {}): DownloadEntry => ({
  itemId: item.id,
  item,
  fileUri: `file:///${item.id}.mp4`,
  posterUrl: null,
  backdropUrl: null,
  sizeBytes: 2 * GB,
  downloadedAt: '2026-12-18T10:00:00Z',
  ...over,
});

beforeEach(() => {
  onlineManager.setOnline(true);
  resetSignedInPhone();
  holdAlerts();
  Object.assign(held.downloads, {
    entries: [],
    downloading: [],
    paused: [],
    queuedItems: [],
    waiting: [],
    totalBytes: 0,
  });
  Object.assign(held.disk, { free: 0, total: 0 });
  held.leftAt = {};
  held.downloads.ahead.taken = [];
});

describe('the downloads on this phone', () => {
  it('says there is none on a phone that holds nothing, beside a Kromie', () => {
    openScreen(<Downloads />);

    expect(screen.getByText('offline.empty')).toBeTruthy();
    expect(screen.getByText('offline.emptyHint')).toBeTruthy();
    expect(screen.getByText('a kromie, holiday')).toBeTruthy();
  });

  it.each([
    ['nothing', []],
    ['a film', [kept(HEAT)]],
  ])('offers to download by itself on a phone that holds %s', (_what, entries) => {
    held.downloads.entries = entries;

    openScreen(<Downloads />);

    expect(screen.getByRole('combobox', { name: /offline\.ahead/ })).toBeTruthy();
  });

  it('names a film with its length and its size', () => {
    held.downloads.entries = [kept(HEAT)];

    openScreen(<Downloads />);

    expect(screen.getByText('Heat')).toBeTruthy();
    expect(screen.getByText(/ · 2\.0 GB$/)).toBeTruthy();
    expect(screen.queryByText('offline.empty')).toBeNull();
  });

  it('shows how much of a film was watched', () => {
    held.downloads.entries = [kept(HEAT), kept(DUNDIES)];
    held.leftAt = {
      [HEAT.id]: { itemId: HEAT.id, positionMs: 5_100_000, durationMs: null, updatedAt: '' },
    };

    openScreen(<Downloads />);

    expect(document.body.innerHTML.match(/width: \d+%/g)).toEqual(['width: 50%']);
  });

  it('tells a title the phone took by itself from one downloaded by hand', () => {
    held.downloads.entries = [kept(HEAT), kept(DUNDIES)];
    held.downloads.ahead.taken = [DUNDIES.id];

    openScreen(<Downloads />);

    expect(screen.getAllByText(/offline\.aheadTaken$/)).toHaveLength(1);
  });

  it('names an episode by its show and its number', () => {
    held.downloads.entries = [kept(DUNDIES)];

    openScreen(<Downloads />);

    expect(screen.getByText('The Office')).toBeTruthy();
    expect(screen.getByText(/^S0?2/)).toBeTruthy();
  });

  it('plays the title pressed', () => {
    held.downloads.entries = [kept(HEAT, { backdropUrl: 'file:///i1.jpg' })];
    openScreen(<Downloads />);

    fireEvent.click(screen.getByText('Heat'));

    expect(signedInPhone.router.push).toHaveBeenCalledWith('/player/i1');
  });

  it('closes the swiped row and deletes its download', () => {
    held.downloads.entries = [kept(HEAT)];
    openScreen(<Downloads />);

    fireEvent.click(screen.getByText('common.delete'));

    expect(held.closed).toHaveBeenCalledTimes(1);
    expect(held.downloads.remove).toHaveBeenCalledWith('i1');
  });
});

describe('a download on its way', () => {
  it('says how far it is', () => {
    held.downloads.downloading = [{ item: HEAT, progress: 0.424, mode: 'downloading' }];

    openScreen(<Downloads />);

    expect(screen.getByText('offline.downloading 42')).toBeTruthy();
  });

  it('gives no share before the first bytes are counted', () => {
    held.downloads.downloading = [{ item: HEAT, progress: -1, mode: 'downloading' }];

    openScreen(<Downloads />);

    expect(screen.getByText('offline.downloading')).toBeTruthy();
  });

  it('says that the server still prepares it, and how far that is once known', () => {
    held.downloads.downloading = [
      { item: HEAT, progress: -1, mode: 'preparing' },
      { item: DUNDIES, progress: 0.5, mode: 'preparing' },
    ];

    openScreen(<Downloads />);

    expect(screen.getByText('offline.preparing')).toBeTruthy();
    expect(screen.getByText('S02E01 · offline.preparing · 50%')).toBeTruthy();
  });

  it('pauses or cancels from its row', () => {
    held.downloads.downloading = [{ item: HEAT, progress: 0.4, mode: 'downloading' }];
    openScreen(<Downloads />);

    fireEvent.click(screen.getByText('Heat'));
    alertButton('offline.pause')?.onPress?.();
    alertButton('offline.cancelDownload')?.onPress?.();

    expect(vi.mocked(Alert.alert).mock.calls[0]?.[0]).toBe('Heat');
    expect(held.downloads.pause).toHaveBeenCalledWith('i1');
    expect(held.downloads.cancel).toHaveBeenCalledWith('i1');
    expect(alertButton('common.back')?.style).toBe('cancel');
  });

  it('resumes or cancels one that is paused', () => {
    held.downloads.paused = [{ item: DUNDIES, progress: 0.25 }];
    openScreen(<Downloads />);

    fireEvent.click(screen.getByText('The Office'));
    alertButton('offline.resume')?.onPress?.();
    alertButton('offline.cancelDownload')?.onPress?.();

    expect(screen.getByText('S02E01 · offline.paused · 25%')).toBeTruthy();
    expect(held.downloads.resume).toHaveBeenCalledWith('e1');
    expect(held.downloads.cancel).toHaveBeenCalledWith('e1');
    expect(alertButton('offline.pause')).toBeUndefined();
  });

  it('only cancels one still waiting its turn', () => {
    held.downloads.queuedItems = [HEAT];
    openScreen(<Downloads />);

    fireEvent.click(screen.getByText('Heat'));
    alertButton('offline.cancelDownload')?.onPress?.();

    expect(screen.getByText('offline.queued')).toBeTruthy();
    expect(vi.mocked(Alert.alert).mock.calls[0]?.[0]).toBe('offline.cancelDownload');
    expect(alertButton('offline.pause')).toBeUndefined();
    expect(held.downloads.cancel).toHaveBeenCalledWith('i1');
  });
});

describe('the episodes of one show', () => {
  it('are told apart while they wait their turn', () => {
    held.downloads.queuedItems = [DUNDIES];

    openScreen(<Downloads />);

    expect(screen.getByText('S02E01 · offline.queued')).toBeTruthy();
  });
});

describe('a title that waits for its smaller version', () => {
  it('says how far the server is, once it started', () => {
    held.downloads.waiting = [
      { item: HEAT, progress: 0.4 },
      { item: DUNDIES, progress: null },
    ];

    openScreen(<Downloads />);

    expect(screen.getByText('Heat')).toBeTruthy();
    expect(screen.getByText('offline.smaller · 40%')).toBeTruthy();
    expect(screen.getByText('S02E01 · offline.smaller · offline.queued')).toBeTruthy();
    expect(screen.queryByText('offline.empty')).toBeNull();
  });

  it('is listed after what runs, what is paused and what is queued', () => {
    held.downloads.waiting = [{ item: HEAT, progress: 0.4 }];
    held.downloads.queuedItems = [DUNDIES];

    openScreen(<Downloads />);

    const rows = screen.getAllByText(/^(Heat|The Office)$/).map((row) => row.textContent);
    expect(rows).toEqual(['The Office', 'Heat']);
  });

  it('offers the full version on a press', () => {
    held.downloads.waiting = [{ item: HEAT, progress: 0.4 }];
    openScreen(<Downloads />);

    fireEvent.click(screen.getByText('Heat'));
    alertButton('offline.downloadNow')?.onPress?.();

    expect(held.downloads.start).toHaveBeenCalledExactlyOnceWith(HEAT);
  });
});

describe('the storage of the phone under its downloads', () => {
  it('shares the disk between the app, the rest and what is free', async () => {
    Object.assign(held.downloads, { entries: [kept(HEAT)], totalBytes: 2 * GB });
    Object.assign(held.disk, { free: 100 * GB, total: 128 * GB });

    openScreen(<Downloads />);

    expect((await screen.findByText(/^KROMA/)).textContent).toBe('KROMA · 2.0 GB');
    expect(screen.getByText(/storageOther/).textContent).toBe('offline.storageOther · 26.0 GB');
    expect(screen.getByText(/storageFree/).textContent).toBe('offline.storageFree · 100 GB');
  });

  it('leaves the app out while no download is finished', async () => {
    held.downloads.queuedItems = [HEAT];
    Object.assign(held.disk, { free: 100 * GB, total: 128 * GB });

    openScreen(<Downloads />);

    expect((await screen.findByText(/storageOther/)).textContent).toContain('28.0 GB');
    expect(screen.queryByText(/^KROMA/)).toBeNull();
  });

  it('shares the disk out with no network too', async () => {
    held.downloads.queuedItems = [HEAT];
    Object.assign(held.disk, { free: 100 * GB, total: 128 * GB });
    onlineManager.setOnline(false);

    openScreen(<Downloads />);

    expect((await screen.findByText(/storageFree/)).textContent).toContain('100 GB');
  });

  it('says nothing on a phone that will not tell the size of its disk', async () => {
    held.downloads.queuedItems = [HEAT];

    openScreen(<Downloads />);
    await waitFor(() => expect(held.capacity).toHaveResolvedWith(0));

    expect(screen.getByText('offline.queued')).toBeTruthy();
    expect(screen.queryByText(/storageFree/)).toBeNull();
  });
});
