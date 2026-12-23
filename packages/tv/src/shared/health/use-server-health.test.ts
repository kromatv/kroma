// @vitest-environment jsdom
import type { KromaClient } from '@kromatv/client';
import { Health } from '@kromatv/client/media';
import { fakeClient } from '@kromatv/client/test';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useServerHealth } from '#tv/shared/health/use-server-health.hook';

const UP = Health.parse({
  status: 'ok',
  ffprobe: true,
  libraries: 1,
  items: 1,
  shows: 1,
  version: '9.9.9',
  minClient: '99.0.0',
});

const health = vi.fn<(options?: { signal?: AbortSignal }) => Promise<Health>>(async () => UP);
const server = fakeClient({ media: { health } });

const offline = () => health.mockRejectedValue(new Error('offline'));

const waits = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

interface Watched {
  client: KromaClient | null;
  enabled: boolean;
}

async function watch(initialProps: Watched = { client: server, enabled: true }) {
  const onReconnect = vi.fn();
  const view = renderHook(
    ({ client, enabled }: Watched) => useServerHealth(client, enabled, onReconnect),
    { initialProps },
  );
  await waits(0);
  return { ...view, onReconnect };
}

beforeEach(() => {
  vi.useFakeTimers();
  health.mockReset();
  health.mockResolvedValue(UP);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('the server a television is signed in at', () => {
  it('says its version', async () => {
    const { result } = await watch();

    expect(result.current).toMatchObject({ online: true, serverVersion: '9.9.9', compat: 'ok' });
  });

  it('is offline after two probes without an answer, not one', async () => {
    const { result } = await watch();
    offline();

    await waits(8000);
    const once = result.current.online;
    await waits(8000);

    expect(once).toBe(true);
    expect(result.current.online).toBe(false);
  });

  it('counts a probe that hangs for four seconds as unanswered', async () => {
    const signals: (AbortSignal | undefined)[] = [];
    await watch();
    health.mockImplementation(({ signal } = {}) => {
      signals.push(signal);
      return new Promise(() => undefined);
    });

    await waits(8000 + 3999);
    const early = signals[0]?.aborted;
    await waits(1);

    expect(early).toBe(false);
    expect(signals[0]?.aborted).toBe(true);
  });

  it('says when it is back, sooner when asked to look again', async () => {
    const { result, onReconnect } = await watch();
    offline();
    await waits(20_000);
    health.mockResolvedValue(UP);

    act(() => result.current.recheck());
    await waits(0);

    expect(result.current.online).toBe(true);
    expect(onReconnect).toHaveBeenCalledOnce();
  });

  it('is forgotten once nobody is signed in', async () => {
    const { result, rerender } = await watch();
    offline();
    await waits(20_000);

    rerender({ client: server, enabled: false });
    act(() => result.current.recheck());

    expect(result.current).toMatchObject({ online: true, serverVersion: null, compat: 'ok' });
  });

  it.each([
    ['without a server', { client: null, enabled: true }],
    ['with nobody signed in', { client: server, enabled: false }],
  ])('is not asked %s', async (_, props) => {
    await watch(props);

    await waits(20_000);

    expect(health).not.toHaveBeenCalled();
  });
});
