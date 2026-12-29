import { act, fireEvent, render, screen } from '@testing-library/react';
import { type ReactNode, useEffect, useSyncExternalStore } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  item: {
    isPending: false,
    isError: true,
    error: new Error('server unavailable'),
    refetch: vi.fn(),
  },
  progress: { isPending: true },
  router: { canGoBack: vi.fn(() => true), back: vi.fn(), replace: vi.fn() },
  retry: vi.fn(),
  recheck: vi.fn(),
  focused: true,
  reachable: true,
  stopped: vi.fn(),
  readers: new Set<() => void>(),
}));

function useNow(key: 'focused' | 'reachable') {
  return useSyncExternalStore(
    (onChange) => {
      state.readers.add(onChange);
      return () => state.readers.delete(onChange);
    },
    () => state[key],
  );
}

function becomes(next: Partial<Pick<typeof state, 'focused' | 'reachable'>>) {
  act(() => {
    Object.assign(state, next);
    for (const onChange of state.readers) {
      onChange();
    }
  });
}

vi.mock('expo-router', () => ({
  useRouter: () => state.router,
  useIsFocused: () => useNow('focused'),
  useLocalSearchParams: () => ({ id: 'film' }),
  Redirect: () => null,
}));
vi.mock('expo-keep-awake', () => ({ useKeepAwake: () => undefined }));
vi.mock('react-native-safe-area-context', () => ({
  SafeAreaProvider: ({ children }: { children: ReactNode }) => children,
  useSafeAreaInsets: () => ({ top: 20, right: 0, bottom: 20, left: 44 }),
}));
vi.mock('#mobile/lib/i18n', () => ({
  useT: () => (key: string) => ({ 'player.back': 'Back', 'error.retry': 'Retry' })[key] ?? key,
}));
vi.mock('#mobile/lib/offline/offline', () => ({
  useServerReachable: () => useNow('reachable'),
  useRecheckServer: () => state.recheck,
}));
vi.mock('#mobile/lib/downloads', () => ({
  useDownloads: () => ({ stateFor: () => ({ status: 'none' }) }),
}));
vi.mock('#mobile/lib/session', () => ({
  useClient: () => ({ query: { media: { item: () => ({}) } } }),
}));
vi.mock('#mobile/lib/progress', () => ({ useOpeningPosition: () => state.progress }));
vi.mock('@tanstack/react-query', () => ({ useQuery: () => state.item }));
vi.mock('#mobile/player/ahead/ready-meanwhile.component', () => ({
  ReadyMeanwhile: () => <span>Got ready meanwhile</span>,
}));
vi.mock('#mobile/player/player-body.component', () => ({
  PlayerBody: () => {
    useEffect(() => state.stopped, []);
    return <span>Active player</span>;
  },
}));

import PlayerRoute, { ErrorBoundary } from '#mobile/app/(app)/player/[id]';

beforeEach(() => {
  vi.stubGlobal('__DEV__', false);
  state.router.canGoBack.mockReturnValue(true);
  state.item.isPending = false;
  state.item.isError = true;
  state.item.error = new Error('server unavailable');
  state.progress.isPending = true;
  state.focused = true;
  state.reachable = true;
});

describe('leaving a player that cannot start', () => {
  it('offers Back and Retry after an item error even while progress is still pending', () => {
    render(<PlayerRoute />);
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(state.router.back).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(state.item.refetch).toHaveBeenCalledOnce();
  });

  it('keeps Back available during loading and falls back to Home on a cold deep link', () => {
    state.item.isPending = true;
    state.item.isError = false;
    state.router.canGoBack.mockReturnValue(false);
    render(<PlayerRoute />);
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(state.router.replace).toHaveBeenCalledWith('/');
  });

  it('provides an exit and recovery action after a render exception', () => {
    render(<ErrorBoundary error={new Error('native player failed')} retry={state.retry} />);
    expect(screen.getByText('native player failed')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(state.router.back).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(state.retry).toHaveBeenCalledOnce();
  });

  it('removes the native player when another route covers it and creates a fresh player on return', () => {
    state.item.isError = false;
    Object.assign(state.item, { data: { id: 'film', durationMs: 7200000 } });
    Object.assign(state.progress, { isPending: false });
    render(<PlayerRoute />);
    expect(screen.getByText('Active player')).toBeTruthy();
    becomes({ focused: false });
    expect(screen.queryByText('Active player')).toBeNull();
    expect(state.stopped).toHaveBeenCalledOnce();
    becomes({ focused: true });
    expect(screen.getByText('Active player')).toBeTruthy();
  });
});

describe('opening a title that the phone holds already', () => {
  it('has it got ready while the server is asked where it was left', () => {
    state.item.isError = false;
    Object.assign(state.item, { data: { id: 'film', durationMs: 7200000 } });

    render(<PlayerRoute />);

    expect(screen.getByText('Got ready meanwhile')).toBeTruthy();
    expect(screen.queryByText('Active player')).toBeNull();
  });
});

describe('opening a title that is not downloaded with the server out of reach', () => {
  it('says it plays once the server answers and leads to the downloads', () => {
    state.reachable = false;

    render(<PlayerRoute />);
    fireEvent.click(screen.getByRole('button', { name: 'offline.downloads' }));

    expect(screen.getByText('offline.noticeTitle')).toBeTruthy();
    expect(screen.getByText('offline.playHint')).toBeTruthy();
    expect(state.router.replace).toHaveBeenCalledWith('/downloads');
  });

  it('asks the server again on a press', () => {
    state.reachable = false;

    render(<PlayerRoute />);
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(state.recheck).toHaveBeenCalledOnce();
    expect(state.item.refetch).toHaveBeenCalledOnce();
  });

  it('says so, not that it failed, when nothing answered its read', () => {
    state.item.error = new TypeError('Network request failed');

    render(<PlayerRoute />);

    expect(screen.getByText('offline.playHint')).toBeTruthy();
    expect(screen.queryByText('Network request failed')).toBeNull();
  });

  it('says so when the server drops before the title starts', () => {
    state.item.isError = false;
    state.item.isPending = true;
    render(<PlayerRoute />);

    becomes({ reachable: false });

    expect(screen.getByText('offline.playHint')).toBeTruthy();
  });

  it('keeps playing when the server drops once the title started', () => {
    state.item.isError = false;
    Object.assign(state.item, { data: { id: 'film', durationMs: 7200000 } });
    Object.assign(state.progress, { isPending: false });
    render(<PlayerRoute />);

    becomes({ reachable: false });

    expect(screen.getByText('Active player')).toBeTruthy();
  });

  it('starts as soon as the server answers again', () => {
    state.reachable = false;
    state.item.isError = false;
    Object.assign(state.item, { data: { id: 'film', durationMs: 7200000 } });
    Object.assign(state.progress, { isPending: false });
    render(<PlayerRoute />);

    becomes({ reachable: true });

    expect(screen.getByText('Active player')).toBeTruthy();
  });
});
