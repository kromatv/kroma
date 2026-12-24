// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { useStreamRefusal } from '#web/features/playback/engine/use-stream-refusal.hook';
import { WebRuntimeProvider } from '#web/shared/lib/providers/web-runtime';
import { createWebTestRuntime } from '#web/shared/lib/providers/web-runtime.fixture';

function refusals(token: string | null) {
  const refreshSession = vi.fn(async () => token);
  const restartAt = vi.fn();
  const runtime = createWebTestRuntime({ refreshSession });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <WebRuntimeProvider value={runtime}>{children}</WebRuntimeProvider>
  );
  const { result } = renderHook(() => useStreamRefusal(restartAt), { wrapper });
  const refuse = (status: number, resumeAt?: number) =>
    act(async () => result.current.refused(status, resumeAt));
  return { result, refuse, refreshSession, restartAt };
}

describe('useStreamRefusal', () => {
  it('renews the session on a 401 and asks again from where the film was', async () => {
    const { result, refuse, restartAt } = refusals('fresh');

    await refuse(401, 0);

    expect(restartAt).toHaveBeenCalledWith(0);
    expect(result.current).toMatchObject({ failure: null, renewals: 1 });
  });

  it('asks again from the same place when the refusal came before the film', async () => {
    const { result, refuse, restartAt } = refusals('fresh');

    await refuse(401);

    expect(restartAt).not.toHaveBeenCalled();
    expect(result.current.renewals).toBe(1);
  });

  it('is denied when the session cannot be renewed', async () => {
    const { result, refuse, restartAt } = refusals(null);

    await refuse(401, 30);

    expect(restartAt).not.toHaveBeenCalled();
    expect(result.current).toMatchObject({ failure: 'denied', renewals: 0 });
  });

  it('renews once, and once more only after the server took a request', async () => {
    const { result, refuse, refreshSession } = refusals('fresh');

    await refuse(401);
    act(() => result.current.accepted());
    await refuse(401);
    expect(result.current).toMatchObject({ failure: null, renewals: 2 });
    await refuse(401);

    expect(refreshSession).toHaveBeenCalledTimes(2);
    expect(result.current.failure).toBe('denied');
  });

  it('fails at once on any other refusal, and keeps it through an answer that is none', async () => {
    const { result, refuse, refreshSession } = refusals('fresh');

    await refuse(404);
    await refuse(200);

    expect(refreshSession).not.toHaveBeenCalled();
    expect(result.current.failure).toBe('missing');
  });
});
