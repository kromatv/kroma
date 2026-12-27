import { renderHook } from '@testing-library/react';
import { Alert, type AlertButton } from 'react-native';
import { beforeEach, describe, expect, it, type Mock, vi } from 'vitest';
import type { DownloadState } from '#mobile/lib/downloads';
import { movie } from '#mobile/lib/downloads/media-item.fixture';

interface Held {
  state: DownloadState;
  start: Mock;
  choose: Mock;
  pause: Mock;
  resume: Mock;
  cancel: Mock;
  remove: Mock;
}

const held = vi.hoisted((): Held => ({
  state: { status: 'none' },
  start: vi.fn(),
  choose: vi.fn(),
  pause: vi.fn(),
  resume: vi.fn(),
  cancel: vi.fn(),
  remove: vi.fn(() => Promise.resolve()),
}));

vi.mock('#mobile/lib/i18n', () => ({
  useT: () => (key: string, vars?: { percent?: unknown }) =>
    vars ? `${key} ${String(vars.percent)}%` : key,
}));
vi.mock('#mobile/lib/downloads', () => ({
  useDownloads: () => ({
    ...held,
    stateFor: () => held.state,
    canDownload: (item: { container: string }) => item.container !== '',
  }),
}));

const { useDownloadAction } = await import('./download-action.hook');

const HEAT = movie([]);

function action(state: DownloadState) {
  held.state = state;
  return renderHook(() => useDownloadAction(HEAT)).result.current;
}

function asked(): AlertButton[] {
  return vi.mocked(Alert.alert).mock.calls.at(-1)?.[2] ?? [];
}

function answer(text: string) {
  asked()
    .find((button) => button.text === text)
    ?.onPress?.();
}

beforeEach(() => {
  vi.spyOn(Alert, 'alert').mockImplementation(() => undefined);
});

describe('a title not downloaded', () => {
  it('offers to download it, in the size the viewer takes', () => {
    const idle = action({ status: 'none' });

    idle.onPress();

    expect([idle.icon, idle.label, idle.progress]).toEqual(['download', 'offline.download', null]);
    expect(held.choose).toHaveBeenCalledWith(HEAT);
  });

  it('is not offered when the title has no file the phone knows of', () => {
    held.state = { status: 'none' };

    const known = renderHook(() => useDownloadAction({ ...HEAT, container: '' })).result.current;

    expect(known.offered).toBe(false);
  });
});

describe('a title waiting its turn', () => {
  it('says it waits and leaves the queue when pressed', () => {
    const queued = action({ status: 'queued' });

    queued.onPress();

    expect(queued.label).toBe('offline.queued');
    expect(held.cancel).toHaveBeenCalledWith(HEAT.id);
  });
});

describe('a title downloading', () => {
  it('shows how far it has come', () => {
    const running = action({ status: 'downloading', progress: 0.424 });

    expect([running.icon, running.label, running.progress]).toEqual([
      'download',
      'offline.downloading 42%',
      0.424,
    ]);
  });

  it('says it is on its way while the size is unknown', () => {
    expect(action({ status: 'downloading', progress: -1 }).label).toBe('offline.inProgress');
  });

  it('asks before pausing it', () => {
    action({ status: 'downloading', progress: 0.5 }).onPress();

    answer('offline.pause');

    expect(asked().map((button) => button.text)).toEqual([
      'offline.pause',
      'offline.cancelDownload',
      'common.back',
    ]);
    expect(held.pause).toHaveBeenCalledWith(HEAT.id);
  });

  it('cancels it when asked to', () => {
    action({ status: 'downloading', progress: 0.5 }).onPress();

    answer('offline.cancelDownload');

    expect(held.cancel).toHaveBeenCalledWith(HEAT.id);
  });
});

describe('a title the server prepares', () => {
  it.each([
    [-1, 'offline.preparing'],
    [0.4, 'offline.preparing\u00a0· 40%'],
  ])('says so, and how far the server is (%s)', (progress, label) => {
    const preparing = action({ status: 'preparing', progress });

    expect([preparing.icon, preparing.label, preparing.progress]).toEqual([
      'clock',
      label,
      progress,
    ]);
  });

  it('is paused or cancelled when asked to', () => {
    action({ status: 'preparing', progress: 0.4 }).onPress();

    answer('offline.pause');
    answer('offline.cancelDownload');

    expect(held.pause).toHaveBeenCalledWith(HEAT.id);
    expect(held.cancel).toHaveBeenCalledWith(HEAT.id);
  });
});

describe('a title the server is making smaller', () => {
  it.each([
    [null, 'offline.smaller · offline.queued'],
    [0.4, 'offline.smaller · 40%'],
  ])('says how far the server is (%s)', (progress, label) => {
    const waiting = action({ status: 'waiting', progress });

    expect([waiting.icon, waiting.label, waiting.progress]).toEqual(['clock', label, null]);
  });

  it('is downloaded in full at once when asked to', () => {
    action({ status: 'waiting', progress: null }).onPress();

    answer('offline.downloadNow');

    expect(vi.mocked(Alert.alert).mock.calls.at(-1)?.[1]).toBe('offline.smallerWaiting');
    expect(held.start).toHaveBeenCalledWith(HEAT);
  });

  it('is given up when asked to', () => {
    action({ status: 'waiting', progress: null }).onPress();

    answer('offline.cancelDownload');

    expect(held.cancel).toHaveBeenCalledWith(HEAT.id);
  });
});

describe('a title paused', () => {
  it('wears the pause glyph and where it stopped', () => {
    const paused = action({ status: 'paused', progress: 0.3 });

    expect([paused.icon, paused.label]).toEqual(['player-pause-filled', 'offline.paused · 30%']);
  });

  it('says only that it is paused while the size is unknown', () => {
    expect(action({ status: 'paused', progress: -1 }).label).toBe('offline.paused');
  });

  it('resumes it when asked to', () => {
    action({ status: 'paused', progress: 0.3 }).onPress();

    answer('offline.resume');

    expect(held.resume).toHaveBeenCalledWith(HEAT.id);
  });
});

describe('a title downloaded', () => {
  const done: DownloadState = {
    status: 'done',
    entry: {
      itemId: HEAT.id,
      item: HEAT,
      fileUri: 'file:///heat.mp4',
      posterUrl: null,
      backdropUrl: null,
      sizeBytes: 1,
      downloadedAt: '2026-01-01T00:00:00Z',
    },
  };

  it('asks before removing the file', () => {
    const kept = action(done);

    kept.onPress();

    expect([kept.icon, kept.label]).toEqual(['check', 'offline.downloaded']);
    expect(held.remove).not.toHaveBeenCalled();
  });

  it('removes the file once confirmed', () => {
    action(done).onPress();

    answer('offline.remove');

    expect(held.remove).toHaveBeenCalledWith(HEAT.id);
  });
});
