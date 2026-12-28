import { MediaItem } from '@kromatv/client/media';
import { fireEvent, screen } from '@testing-library/react';
import { Alert } from 'react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DownloadingMode } from '#mobile/lib/downloads';
import { episodeOf, movie } from '#mobile/lib/downloads/media-item.fixture';
import type { Pace } from '#mobile/lib/downloads/pace/pace-meter';
import { longPress } from '#mobile/lib/long-press.fixture';
import {
  alertButton,
  holdAlerts,
  openScreen,
  resetSignedInPhone,
  signedInPhone,
} from '#mobile/screens/signed-in-phone.fixture';

interface Moving {
  item: MediaItem;
  progress: number;
}

const held = vi.hoisted(() => {
  const downloading: (Moving & { mode: DownloadingMode })[] = [];
  const paused: Moving[] = [];
  const queuedItems: MediaItem[] = [];
  const waiting: { item: MediaItem; progress: number | null }[] = [];
  const pace: Pace = { rate: null, carried: {} };
  return {
    pace,
    keepAwake: vi.fn(),
    downloads: {
      downloading,
      paused,
      queuedItems,
      waiting,
      smaller: new Set<string>(),
      pace: { subscribe: () => () => undefined, read: () => held.pace },
      start: vi.fn(),
      canDownload: () => true,
      stateFor: (id: string) => ({
        status: 'waiting',
        progress: held.downloads.waiting.find(({ item }) => item.id === id)?.progress ?? null,
      }),
      pause: vi.fn(),
      resume: vi.fn(),
      cancel: vi.fn(),
    },
  };
});

vi.mock(
  '#mobile/lib/i18n',
  async () => (await import('#mobile/screens/signed-in-phone.fixture')).i18nStub,
);
vi.mock(
  'expo-router',
  async () => (await import('#mobile/screens/signed-in-phone.fixture')).routerStub,
);
vi.mock('expo-keep-awake', () => ({ useKeepAwake: held.keepAwake }));
vi.mock('#mobile/lib/session', () => ({ useClient: () => signedInPhone.client }));
vi.mock('#mobile/lib/downloads', () => ({ useDownloads: () => held.downloads }));

const { UnderWay } = await import('./under-way.component');

const GB = 2 ** 30;
const HEAT = movie([]);
const DUNDIES = episodeOf('office');

beforeEach(() => {
  resetSignedInPhone();
  holdAlerts();
  Object.assign(held.downloads, {
    downloading: [],
    paused: [],
    queuedItems: [],
    waiting: [],
    smaller: new Set(),
  });
  held.pace = { rate: null, carried: {} };
});

it('draws nothing while there is nothing to download', () => {
  openScreen(<UnderWay />);

  expect(screen.queryByText('offline.inProgress')).toBeNull();
});

const progressBar = (name: string) =>
  screen.getByRole('progressbar', { name }).getAttribute('aria-valuenow');

describe('a download on its way', () => {
  it('says how long it still takes and how fast it comes', () => {
    held.downloads.downloading = [{ item: HEAT, progress: 0.5, mode: 'downloading' }];
    held.pace = { rate: GB / 100, carried: { [HEAT.id]: { done: GB, total: 2 * GB } } };

    openScreen(<UnderWay />);

    expect(screen.getByText('2.0 GB')).toBeTruthy();
    expect(
      screen.getByText(/^offline\.timeLeft .* · offline\.speed 10\.2 MB$/).textContent,
    ).toMatch(/format\.durationMinutes|2 min/);
    expect(screen.queryByText('content.titleCount 1')).toBeNull();
  });

  it('says that the time is being worked out before its speed is known', () => {
    held.downloads.downloading = [{ item: HEAT, progress: -1, mode: 'downloading' }];

    openScreen(<UnderWay />);

    expect(screen.getByText('offline.measuring')).toBeTruthy();
  });

  it('says that the server still prepares it, and how far that is once known', () => {
    held.downloads.downloading = [
      { item: HEAT, progress: -1, mode: 'preparing' },
      { item: DUNDIES, progress: 0.5, mode: 'preparing' },
    ];

    openScreen(<UnderWay />);

    expect(screen.getByText('offline.preparing')).toBeTruthy();
    expect(screen.getByText('offline.preparing · 50%')).toBeTruthy();
  });

  it.each([
    ['pauses', 'offline.pause', 'pause'],
    ['takes up again', 'offline.resume', 'resume'],
  ] as const)('%s from the button in its ring', (_what, name, act) => {
    if (act === 'pause') {
      held.downloads.downloading = [{ item: HEAT, progress: 0.4, mode: 'downloading' }];
    } else {
      held.downloads.paused = [{ item: HEAT, progress: 0.4 }];
    }
    openScreen(<UnderWay />);

    fireEvent.click(screen.getByRole('button', { name: `${name} · Heat` }));

    expect(held.downloads[act]).toHaveBeenCalledExactlyOnceWith('i1');
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  it('pauses or cancels from its row', () => {
    held.downloads.downloading = [{ item: HEAT, progress: 0.4, mode: 'downloading' }];
    openScreen(<UnderWay />);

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
    openScreen(<UnderWay />);

    fireEvent.click(screen.getByText('The Office'));
    alertButton('offline.resume')?.onPress?.();
    alertButton('offline.cancelDownload')?.onPress?.();

    expect(screen.getByText('offline.paused')).toBeTruthy();
    expect(held.downloads.resume).toHaveBeenCalledWith('e1');
    expect(held.downloads.cancel).toHaveBeenCalledWith('e1');
    expect(alertButton('offline.pause')).toBeUndefined();
  });

  it.each([
    ['pauses', 'offline.pause', 'pause'],
    ['cancels', 'offline.cancelDownload', 'cancel'],
  ] as const)('%s from the menu of a long press, with no question', (_what, name, act) => {
    held.downloads.downloading = [{ item: HEAT, progress: 0.4, mode: 'downloading' }];
    openScreen(<UnderWay />);

    longPress(screen.getByText('Heat'));
    fireEvent.click(screen.getByRole('menuitem', { name }));

    expect(held.downloads[act]).toHaveBeenCalledExactlyOnceWith('i1');
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  it('offers no pause in the menu of one still waiting its turn', () => {
    held.downloads.queuedItems = [HEAT];
    openScreen(<UnderWay />);

    longPress(screen.getByText('Heat'));

    const entries = screen.getAllByRole('menuitem').map((entry) => entry.textContent);
    expect(entries).toEqual(['content.seeDetails', 'offline.cancelDownload']);
  });

  it('leads from the menu of a long press to the show of an episode', () => {
    held.downloads.queuedItems = [DUNDIES];
    openScreen(<UnderWay />);

    longPress(screen.getByText('The Office'));
    fireEvent.click(screen.getByRole('menuitem', { name: 'content.openShow' }));

    expect(signedInPhone.router.push).toHaveBeenCalledExactlyOnceWith('/show/office');
  });

  it('only cancels one still waiting its turn', () => {
    held.downloads.queuedItems = [HEAT];
    openScreen(<UnderWay />);

    fireEvent.click(screen.getByText('Heat'));
    alertButton('offline.cancelDownload')?.onPress?.();

    expect(screen.getByText('offline.queued')).toBeTruthy();
    expect(vi.mocked(Alert.alert).mock.calls[0]?.[0]).toBe('offline.cancelDownload');
    expect(alertButton('offline.pause')).toBeUndefined();
    expect(held.downloads.cancel).toHaveBeenCalledWith('i1');
  });
});

describe('several downloads on their way', () => {
  const NEXT = MediaItem.parse({
    ...DUNDIES,
    files: [{ ...DUNDIES, id: 'f1', size: GB, probed: true }],
  });

  it('say when each of them and all of them are here', () => {
    held.downloads.downloading = [{ item: HEAT, progress: 0.5, mode: 'downloading' }];
    held.downloads.queuedItems = [NEXT];
    held.pace = { rate: GB / 30, carried: { [HEAT.id]: { done: GB, total: 2 * GB } } };

    openScreen(<UnderWay />);

    expect(screen.getByText('offline.timeLeft format.durationMinutes 1')).toBeTruthy();
    expect(screen.getByText('content.titleCount 2 · offline.ofSize 1.0 GB 3.0 GB')).toBeTruthy();
    expect(screen.getByText(/^offline\.timeLeft format\.durationSeconds 30 · /)).toBeTruthy();
    expect(screen.getByText('offline.readyIn format.durationMinutes 1')).toBeTruthy();
    expect(progressBar('offline.inProgress')).toBe('33');
  });

  it('promise nothing past a smaller one, whose size is not known', () => {
    held.downloads.downloading = [{ item: HEAT, progress: 0.5, mode: 'downloading' }];
    held.downloads.queuedItems = [NEXT];
    held.downloads.smaller = new Set([NEXT.id]);
    held.pace = { rate: GB / 30, carried: { [HEAT.id]: { done: GB, total: 2 * GB } } };

    openScreen(<UnderWay />);

    expect(screen.getByText('offline.queued')).toBeTruthy();
    expect(screen.getByText('content.titleCount 2')).toBeTruthy();
  });

  it('wait with the one that is paused', () => {
    held.downloads.paused = [{ item: HEAT, progress: 0.5 }];
    held.downloads.queuedItems = [NEXT];
    held.pace = { rate: GB / 30, carried: {} };

    openScreen(<UnderWay />);

    expect(screen.getAllByText('offline.paused')).toHaveLength(2);
    expect(screen.getByText('offline.queued')).toBeTruthy();
  });

  it('say that nothing arrives while none of them moves', () => {
    held.downloads.queuedItems = [HEAT, NEXT];
    held.pace = { rate: GB / 30, carried: {} };

    openScreen(<UnderWay />);

    expect(screen.getByText('offline.stalled')).toBeTruthy();
  });

  it('turn no ring for one that has not started', () => {
    held.downloads.downloading = [{ item: HEAT, progress: -1, mode: 'preparing' }];
    held.downloads.queuedItems = [DUNDIES];

    openScreen(<UnderWay />);

    expect(document.querySelectorAll('[aria-busy="true"]')).toHaveLength(1);
  });
});

describe('the screen', () => {
  it('stays on while a download moves', () => {
    held.downloads.downloading = [{ item: HEAT, progress: 0.5, mode: 'downloading' }];

    openScreen(<UnderWay />);

    expect(held.keepAwake).toHaveBeenCalled();
  });

  it('may go dark while all of them are paused or wait their turn', () => {
    held.downloads.paused = [{ item: HEAT, progress: 0.5 }];
    held.downloads.queuedItems = [DUNDIES];

    openScreen(<UnderWay />);

    expect(held.keepAwake).not.toHaveBeenCalled();
  });
});

describe('a title that waits for its smaller version', () => {
  it('says how far the server is, once it started', () => {
    held.downloads.waiting = [
      { item: HEAT, progress: 0.4 },
      { item: DUNDIES, progress: null },
    ];

    openScreen(<UnderWay />);

    expect(screen.getByText('Heat')).toBeTruthy();
    expect(screen.getByText('offline.smaller · 40%')).toBeTruthy();
    expect(screen.getByText('offline.smaller · offline.queued')).toBeTruthy();
  });

  it('is listed after what runs, what is paused and what is queued', () => {
    held.downloads.waiting = [{ item: HEAT, progress: 0.4 }];
    held.downloads.queuedItems = [DUNDIES];

    openScreen(<UnderWay />);

    const rows = screen.getAllByText(/^(Heat|The Office)$/).map((row) => row.textContent);
    expect(rows).toEqual(['The Office', 'Heat']);
  });

  it('offers the full version on a press', () => {
    held.downloads.waiting = [{ item: HEAT, progress: 0.4 }];
    openScreen(<UnderWay />);

    fireEvent.click(screen.getByText('Heat'));
    alertButton('offline.downloadNow')?.onPress?.();

    expect(held.downloads.start).toHaveBeenCalledExactlyOnceWith(HEAT);
  });
});
