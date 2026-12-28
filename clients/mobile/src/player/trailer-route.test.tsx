import type { TrailerList } from '@kromatv/client/trailers';
import { ThemeProvider, useTheme } from '@kromatv/ui/kit';
import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MOBILE, MOBILE_LIGHT } from '#mobile/lib/theme';

interface List {
  data: TrailerList | undefined;
  error: Error | null;
  isPending: boolean;
  isError: boolean;
  isSuccess: boolean;
  refetch: () => void;
}

const reading = vi.hoisted(() => (): List => ({
  data: undefined,
  error: null,
  isPending: true,
  isError: false,
  isSuccess: false,
  refetch: vi.fn(),
}));

const phone = vi.hoisted(() => ({
  list: reading(),
  reachable: true,
  recheck: vi.fn(),
  router: { canGoBack: () => true, back: vi.fn(), replace: vi.fn() },
}));

vi.mock('#ui/lib/platform', () => ({ WEB: false }));
vi.mock('expo-router', () => ({
  useRouter: () => phone.router,
  useIsFocused: () => true,
  useLocalSearchParams: () => ({ kind: 'movie', tmdbId: '42', title: 'Heat' }),
  Redirect: () => null,
}));
vi.mock('expo-keep-awake', () => ({ useKeepAwake: () => undefined }));
vi.mock('react-native-safe-area-context', () => ({
  SafeAreaProvider: ({ children }: { children: ReactNode }) => children,
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
vi.mock('@tanstack/react-query', () => ({ useQuery: () => phone.list }));
vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));
vi.mock('#mobile/lib/offline/offline', () => ({
  useServerReachable: () => phone.reachable,
  useRecheckServer: () => phone.recheck,
}));
vi.mock('#mobile/lib/session', () => ({
  useClient: () => ({ query: { trailers: { list: () => ({}) } } }),
}));
vi.mock('#mobile/player/trailer-player.component', () => ({
  TrailerPlayer: ({ title }: { title: string }) => (
    <p title={useTheme().colors.bg}>{`playing ${title}`}</p>
  ),
}));

const { default: TrailerRoute, ErrorBoundary } =
  await import('#mobile/app/(app)/trailer/[kind]/[tmdbId]');

const TRAILERS: TrailerList = {
  playable: true,
  trailers: [
    {
      video: 'Ox8ZLF6cGM0',
      name: 'Official Trailer',
      language: 'fr',
      version: 'localized',
      kind: 'trailer',
      official: true,
    },
  ],
};

const FAILED = { isPending: false, isError: true };

beforeEach(() => {
  phone.list = reading();
  phone.reachable = true;
});

describe('opening a trailer', () => {
  it('waits for the list, then plays', () => {
    const { rerender } = render(<TrailerRoute />);
    const waiting = screen.queryByText('common.loading');

    phone.list = { ...reading(), data: TRAILERS, isPending: false, isSuccess: true };
    rerender(<TrailerRoute />);

    expect(waiting).toBeTruthy();
    expect(screen.getByText('playing Heat')).toBeTruthy();
  });

  it('plays on the dark ground when the rest of the app is light', () => {
    phone.list = { ...reading(), data: TRAILERS, isPending: false, isSuccess: true };

    render(
      <ThemeProvider theme={MOBILE_LIGHT}>
        <TrailerRoute />
      </ThemeProvider>,
    );

    expect(screen.getByText('playing Heat').title).toBe(MOBILE.colors.bg);
  });

  it('says a server that failed could not give it, with a retry', () => {
    Object.assign(phone.list, FAILED, { error: new Error('boom') });
    render(<TrailerRoute />);

    fireEvent.click(screen.getByRole('button', { name: 'error.retry' }));

    expect(screen.getByText('trailer.failed')).toBeTruthy();
    expect(phone.list.refetch).toHaveBeenCalledOnce();
  });

  it('says the same of a player that broke, and opens it again on a press', () => {
    const reopen = vi.fn();
    render(<ErrorBoundary error={new Error('boom')} retry={reopen} />);

    fireEvent.click(screen.getByRole('button', { name: 'error.retry' }));

    expect(screen.getByText('trailer.failed')).toBeTruthy();
    expect(reopen).toHaveBeenCalledOnce();
  });

  it.each([
    ['out of reach', () => Object.assign(phone, { reachable: false })],
    [
      'silent',
      () => Object.assign(phone.list, FAILED, { error: new TypeError('Network request failed') }),
    ],
  ])('leads to the downloads with the server %s', (_, lose) => {
    lose();
    render(<TrailerRoute />);

    fireEvent.click(screen.getByRole('button', { name: 'offline.downloads' }));
    fireEvent.click(screen.getByRole('button', { name: 'error.retry' }));

    expect(screen.getByText('offline.noticeHint')).toBeTruthy();
    expect(phone.router.replace).toHaveBeenCalledWith('/downloads');
    expect(phone.recheck).toHaveBeenCalledOnce();
    expect(phone.list.refetch).toHaveBeenCalledOnce();
  });
});
