// @vitest-environment jsdom

import { MediaItem } from '@kromatv/client/media';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { Alert } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DownloadEntry } from '#mobile/lib/downloads';
import { movie } from '#mobile/lib/downloads/media-item.fixture';

interface Listed {
  entries: DownloadEntry[];
  downloading: { item: MediaItem; progress: number; mode: 'downloading' }[];
  paused: { item: MediaItem; progress: number }[];
  queuedItems: MediaItem[];
  waiting: { item: MediaItem; progress: number | null }[];
}

const nothing: Listed = {
  entries: [],
  downloading: [],
  paused: [],
  queuedItems: [],
  waiting: [],
};

const held = vi.hoisted(() => {
  const listed: { now: Listed | null } = { now: null };
  return { listed, start: vi.fn() };
});

vi.mock('expo-router', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('expo-file-system/legacy', () => ({
  getFreeDiskStorageAsync: async () => 0,
  getTotalDiskCapacityAsync: async () => 0,
}));
vi.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
vi.mock('react-native-gesture-handler/ReanimatedSwipeable', () => ({
  default: ({ children }: Readonly<{ children: ReactNode }>) => children,
}));
vi.mock('@gorhom/bottom-sheet', () => ({}));
vi.mock('#mobile/components/clear-watched-action.component', () => ({
  ClearWatchedAction: () => null,
}));
vi.mock('#mobile/lib/i18n', () => ({
  useT: () => (key: string, vars?: Record<string, string | number>) =>
    [key, ...Object.values(vars ?? {})].join(' '),
}));
vi.mock('#mobile/lib/session', () => ({
  useClient: () => ({ media: { artwork: { backdropFor: () => null, posterFor: () => null } } }),
}));
vi.mock('#mobile/lib/downloads', () => ({
  useDownloads: () => ({
    ...held.listed.now,
    totalBytes: 0,
    start: held.start,
    canDownload: () => true,
    stateFor: (id: string) => {
      const waited = held.listed.now?.waiting.find(({ item }) => item.id === id);
      return waited ? { status: 'waiting', progress: waited.progress } : { status: 'none' };
    },
  }),
}));

const { default: Downloads } = await import('../app/(app)/downloads');

const titled = (title: string): MediaItem =>
  MediaItem.parse({ ...movie([]), id: `itm_${title}`, title });

function opened(listed: Partial<Listed>) {
  held.listed.now = { ...nothing, ...listed };
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Downloads />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.spyOn(Alert, 'alert').mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('the downloads screen', () => {
  it('lists a title that waits for its smaller version, and how far the server is', () => {
    opened({
      waiting: [
        { item: titled('Heat'), progress: 0.4 },
        { item: titled('Ronin'), progress: null },
      ],
    });

    expect(screen.getByText('Heat')).toBeTruthy();
    expect(screen.getByText('offline.smaller · 40%')).toBeTruthy();
    expect(screen.getByText('offline.smaller · offline.queued')).toBeTruthy();
    expect(screen.queryByText('offline.empty')).toBeNull();
  });

  it('offers the full version of a waiting title on a press', () => {
    const heat = titled('Heat');
    opened({ waiting: [{ item: heat, progress: 0.4 }] });

    fireEvent.click(screen.getByText('Heat'));
    const buttons = vi.mocked(Alert.alert).mock.calls.at(-1)?.[2] ?? [];
    buttons.find(({ text }) => text === 'offline.downloadNow')?.onPress?.();

    expect(held.start).toHaveBeenCalledExactlyOnceWith(heat);
  });

  it('lists what runs, what is paused and what is queued beside it', () => {
    opened({
      downloading: [{ item: titled('Heat'), progress: 0.5, mode: 'downloading' }],
      paused: [{ item: titled('Ronin'), progress: 0.25 }],
      queuedItems: [titled('Thief')],
    });

    expect(screen.getByText('offline.downloading 50')).toBeTruthy();
    expect(screen.getByText('offline.paused · 25%')).toBeTruthy();
    expect(screen.getByText('offline.queued')).toBeTruthy();
  });

  it('says so when there is nothing on the phone and nothing on its way', () => {
    opened({});

    expect(screen.getByText('offline.empty')).toBeTruthy();
  });
});
