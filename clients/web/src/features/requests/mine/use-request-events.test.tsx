// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  announce,
  type EventSocket,
  openedSockets,
} from '#web/shared/lib/events/event-socket.fixture';
import { WebRuntimeProvider } from '#web/shared/lib/providers/web-runtime';
import { createWebTestRuntime } from '#web/shared/lib/providers/web-runtime.fixture';
import { useRequestEvents } from './use-request-events.hook';

const PAUSE_MS = 1200;

const reload = vi.fn();
let sockets: EventSocket[] = [];

function listen() {
  const runtime = createWebTestRuntime({ sessionToken: 'ana-access' });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <WebRuntimeProvider value={runtime}>{children}</WebRuntimeProvider>
  );
  return renderHook(() => useRequestEvents(reload), { wrapper });
}

const updated = () => act(() => announce(sockets.at(-1), { type: 'request.updated' }));
const pass = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

beforeEach(() => {
  vi.useFakeTimers();
  sockets = openedSockets();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  reload.mockReset();
});

describe('the updates of a request', () => {
  it('reload at once, then once more after the pause for those that came during it', () => {
    listen();

    updated();
    updated();
    updated();
    expect(reload).toHaveBeenCalledTimes(1);

    pass(PAUSE_MS - 1);
    expect(reload).toHaveBeenCalledTimes(1);

    pass(1);
    expect(reload).toHaveBeenCalledTimes(2);

    pass(PAUSE_MS);
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it('pause again after the reload that was owed', () => {
    listen();
    updated();
    updated();
    pass(PAUSE_MS);

    updated();
    expect(reload).toHaveBeenCalledTimes(2);

    pass(PAUSE_MS);
    expect(reload).toHaveBeenCalledTimes(3);
  });

  it('reload at once again when the pause was quiet', () => {
    listen();
    updated();
    pass(PAUSE_MS);

    updated();

    expect(reload).toHaveBeenCalledTimes(2);
  });

  it('reload nothing once the page is left', () => {
    const { unmount } = listen();
    updated();
    updated();
    unmount();

    vi.advanceTimersByTime(PAUSE_MS);

    expect(reload).toHaveBeenCalledTimes(1);
  });
});
