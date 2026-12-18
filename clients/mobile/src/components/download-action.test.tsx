// @vitest-environment jsdom

import { cleanup, renderHook } from '@testing-library/react';
import { Alert, type AlertButton } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, type Mock, vi } from 'vitest';
import type { DownloadState } from '#mobile/lib/downloads';
import { movie } from '#mobile/lib/downloads/media-item.fixture';

interface Held {
  state: DownloadState;
  start: Mock;
  pause: Mock;
  resume: Mock;
  cancel: Mock;
  remove: Mock;
}

const held = vi.hoisted((): Held => ({
  state: { status: 'none' },
  start: vi.fn(),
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

function choose(text: string) {
  asked()
    .find((button) => button.text === text)
    ?.onPress?.();
}

beforeEach(() => {
  vi.spyOn(Alert, 'alert').mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('a title not downloaded', () => {
  it('offers to download it and starts at once', () => {
    const idle = action({ status: 'none' });

    idle.onPress();

    expect([idle.icon, idle.label, idle.progress]).toEqual(['download', 'offline.download', 0]);
    expect(held.start).toHaveBeenCalledWith(HEAT);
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

  it('drops the percent while the size is unknown', () => {
    expect(action({ status: 'downloading', progress: -1 }).label).toBe('offline.downloading');
  });

  it('asks before pausing it', () => {
    action({ status: 'downloading', progress: 0.5 }).onPress();

    choose('offline.pause');

    expect(asked().map((button) => button.text)).toEqual([
      'offline.pause',
      'offline.cancelDownload',
      'common.back',
    ]);
    expect(held.pause).toHaveBeenCalledWith(HEAT.id);
  });

  it('cancels it when asked to', () => {
    action({ status: 'downloading', progress: 0.5 }).onPress();

    choose('offline.cancelDownload');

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

    choose('offline.resume');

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

    choose('offline.remove');

    expect(held.remove).toHaveBeenCalledWith(HEAT.id);
  });
});
