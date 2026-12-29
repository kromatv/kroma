import type { KromaClient } from '@kromatv/client';
import type { ContinueItem } from '@kromatv/client/media';
import { fakeClient } from '@kromatv/client/test';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LauncherProvider } from '#tv/shared/launcher/launcher';
import { mediaItem } from '#tv/shared/media.fixtures';
import { ContinueProvider, useContinue } from '#tv/shared/providers/continue';

const session = vi.hoisted((): { user: object | null; client: KromaClient | null } => ({
  user: null,
  client: null,
}));

vi.mock('#tv/shared/providers/auth', () => ({
  useAuth: () => ({ user: session.user, ready: true }),
}));
vi.mock('#tv/shared/providers/connection', () => ({
  useConnection: () => ({ client: session.client }),
}));

const DUNE: ContinueItem = {
  item: mediaItem({ id: 'dune', title: 'Dune', kind: 'movie' }),
  positionMs: 600_000,
  durationMs: 6_000_000,
  updatedAt: '2026-01-01T00:00:00Z',
};

const continueWatching = vi.fn(async () => [DUNE]);
const launcher = { setContinueWatching: vi.fn<(json: string) => void>(), setHomeChannel: vi.fn() };

const LATER_MS = 5000;

const published = () =>
  launcher.setContinueWatching.mock.calls.map(([json]) =>
    JSON.parse(json).map(({ id }: { id: string }) => id),
  );

async function open(backend: typeof launcher | null = launcher) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <LauncherProvider value={backend}>
      <ContinueProvider>{children}</ContinueProvider>
    </LauncherProvider>
  );
  const view = renderHook(() => useContinue(), { wrapper });
  await act(async () => {});
  return view;
}

async function comeBackLater(revisit: () => void) {
  vi.setSystemTime(Date.now() + LATER_MS);
  await act(async () => revisit());
}

beforeEach(() => {
  session.user = { id: 'ana' };
  session.client = fakeClient({
    playback: { continueWatching },
    media: { artwork: { backdropFor: () => null } },
  });
});

describe('what a viewer goes on watching', () => {
  it('is read once they are signed in', async () => {
    const { result } = await open();

    expect(result.current.items).toEqual([DUNE]);
  });

  it('is read again when a screen opens later, and kept when the server does not answer', async () => {
    const { result } = await open();
    continueWatching.mockRejectedValueOnce(new Error('offline'));

    await comeBackLater(result.current.revisit);

    expect(continueWatching).toHaveBeenCalledTimes(2);
    expect(result.current.items).toEqual([DUNE]);
  });

  it('is read again at once when a title is taken out of it', async () => {
    const { result } = await open();
    continueWatching.mockResolvedValueOnce([]);

    await act(async () => result.current.refresh());

    expect(result.current.items).toEqual([]);
  });

  it('is gone once they sign out, and not asked for', async () => {
    const { result, rerender } = await open();

    session.user = null;
    rerender();
    await comeBackLater(result.current.revisit);

    expect(result.current.items).toEqual([]);
    expect(continueWatching).toHaveBeenCalledOnce();
  });
});

describe('the row on the home screen of the television', () => {
  it('follows the list, and clears it on the way in', async () => {
    await open();

    expect(published()).toEqual([[], ['dune']]);
  });

  it('is not published twice for the same list', async () => {
    const { result } = await open();
    continueWatching.mockResolvedValueOnce([{ ...DUNE }]);

    await comeBackLater(result.current.revisit);

    expect(published()).toHaveLength(2);
  });

  it('is left alone on a television without one, or without a server', async () => {
    await open(null);
    session.client = null;
    await open();

    expect(launcher.setContinueWatching).not.toHaveBeenCalled();
  });
});
