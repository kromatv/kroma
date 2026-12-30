// @vitest-environment jsdom

import { fakeClient } from '@kromatv/client/test';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { deferred } from '../deferred.fixture';

const phone = vi.hoisted(() => ({ reachable: true, tell: new Set<() => void>() }));
const sendCrashes = vi.hoisted(() => vi.fn());
vi.mock('../offline/offline', () => ({ useServerReachable: () => phone.reachable }));
vi.mock('./crash-log', () => ({
  sendCrashes,
  onCrash: (listener: () => void) => {
    phone.tell.add(listener);
    return () => phone.tell.delete(listener);
  },
}));

const { useCrashReports } = await import('./crash-reports.hook');

const client = fakeClient();
const crash = () => act(async () => phone.tell.forEach((listener) => listener()));

beforeEach(() => {
  phone.reachable = true;
  sendCrashes.mockReset().mockResolvedValue(undefined);
});

describe('useCrashReports', () => {
  it('sends what an earlier run of the app kept, and then each new one', async () => {
    renderHook(() => useCrashReports(client));
    await act(async () => undefined);
    expect(sendCrashes.mock.calls).toEqual([[client, localStorage]]);

    await crash();

    expect(sendCrashes).toHaveBeenCalledTimes(2);
  });

  it('waits for the server to answer', async () => {
    phone.reachable = false;
    const { rerender } = renderHook(() => useCrashReports(client));
    await crash();
    expect(sendCrashes).not.toHaveBeenCalled();

    phone.reachable = true;
    rerender();
    await act(async () => undefined);

    expect(sendCrashes).toHaveBeenCalledOnce();
  });

  it('sends one at a time, so that none is sent twice', async () => {
    const first = deferred<undefined>();
    sendCrashes.mockReturnValueOnce(first.promise);
    renderHook(() => useCrashReports(client));
    await crash();
    expect(sendCrashes).toHaveBeenCalledOnce();

    await act(async () => first.resolve(undefined));

    expect(sendCrashes).toHaveBeenCalledTimes(2);
  });

  it('sends nothing with no server, nor once the app has left it', async () => {
    const signedOut = renderHook(() => useCrashReports(null));
    const signedIn = renderHook(() => useCrashReports(client));
    await act(async () => undefined);
    signedIn.unmount();
    await crash();

    expect(sendCrashes).toHaveBeenCalledOnce();
    signedOut.unmount();
  });
});
