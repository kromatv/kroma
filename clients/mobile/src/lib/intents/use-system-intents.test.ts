// @vitest-environment jsdom

import { renderHook } from '@testing-library/react';
import type { AppIntentInvocation, AppIntentsHandler } from 'expo-app-intents';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => {
  const handlers: AppIntentsHandler[] = [];
  return {
    handlers,
    remove: vi.fn(async () => undefined),
    push: vi.fn(),
    play: vi.fn(async () => undefined),
    upNext: vi.fn(async () => null),
    itemProgress: vi.fn(async () => null),
  };
});

vi.mock('expo-app-intents', () => ({
  useAppIntents: (handler: AppIntentsHandler) => {
    state.handlers.push(handler);
  },
  removePendingInvocationAsync: state.remove,
}));
vi.mock('expo-router', () => ({ useRouter: () => ({ push: state.push }) }));
vi.mock('#mobile/lib/play.hook', () => ({ usePlay: () => ({ play: state.play }) }));
vi.mock('#mobile/lib/session', () => ({
  useClient: () => ({
    playback: { upNext: state.upNext, itemProgress: state.itemProgress },
  }),
}));

const { useSystemIntents } = await import('./use-system-intents.hook');

const invocation = (name: string, id: string, createdAt: number): AppIntentInvocation => ({
  id: `inv-${createdAt}`,
  name,
  params: { id },
  createdAt,
});

async function deliver(pending: AppIntentInvocation[]) {
  renderHook(() => useSystemIntents());
  await state.handlers.at(-1)?.(pending, null);
}

beforeEach(() => {
  vi.clearAllMocks();
  state.handlers.length = 0;
});

describe('useSystemIntents', () => {
  it('opens the page of the title asked for and takes the ask off the queue', async () => {
    await deliver([invocation('openTitle', 'show:s1', 1)]);

    expect(state.remove).toHaveBeenCalledWith('inv-1');
    expect(state.push).toHaveBeenCalledWith('/show/s1');
  });

  it('plays a film from its start when nothing was watched', async () => {
    await deliver([invocation('playTitle', 'movie:m1', 1)]);

    expect(state.play).toHaveBeenCalledWith('m1', 0);
    expect(state.push).not.toHaveBeenCalled();
  });

  it('opens the downloads to clear the watched ones when that is the newest ask', async () => {
    await deliver([
      invocation('openTitle', 'show:s1', 1),
      invocation('clearWatchedDownloads', '', 2),
    ]);

    expect(state.remove).toHaveBeenCalledTimes(2);
    expect(state.push).toHaveBeenCalledWith({
      pathname: '/downloads',
      params: { clear: 'watched' },
    });
  });

  it('leaves alone the asks this app does not answer', async () => {
    await deliver([invocation('somethingElse', 'movie:m1', 1)]);

    expect(state.remove).not.toHaveBeenCalled();
    expect(state.push).not.toHaveBeenCalled();
  });
});
