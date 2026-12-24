// @vitest-environment jsdom

import { fakeClient } from '@kromatv/client/test';
import { act } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  alert,
  downloading,
  failsWith,
  finishes,
  flush,
  ids,
  network,
  resetDownloads,
  session,
  transfer,
  transferred,
} from './downloads.fixture';
import { TransferInterrupted } from './transfer-hooks';

beforeEach(resetDownloads);
afterEach(() => {
  vi.useRealTimers();
});

describe('an interrupted transfer', () => {
  it('goes back to the head of the queue without alerting', async () => {
    const view = await downloading('a', 'b');

    await failsWith('a', new TransferInterrupted('the tunnel died'));

    expect(alert).not.toHaveBeenCalled();
    expect(ids(view.result.current.queuedItems)).toEqual(['a', 'b']);
    expect(transfer.runTransfer).toHaveBeenCalledTimes(1);
  });

  it('restarts when the backoff timer fires', async () => {
    const view = await downloading('a');
    await failsWith('a', new TransferInterrupted('the tunnel died'));

    await act(async () => void (await vi.advanceTimersByTimeAsync(5000)));

    expect(transfer.runTransfer).toHaveBeenCalledTimes(2);
    expect(view.result.current.stateFor('a')).toEqual({ status: 'downloading', progress: 0 });
  });

  it('restarts as soon as the network comes back', async () => {
    const view = await downloading('a');
    await failsWith('a', new TransferInterrupted('the tunnel died'));

    await act(async () => {
      network.listener?.({ isConnected: true });
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(transfer.runTransfer).toHaveBeenCalledTimes(2);
    expect(view.result.current.stateFor('a')).toEqual({ status: 'downloading', progress: 0 });
  });

  it('drops its retry timer when the provider unmounts', async () => {
    const view = await downloading('a');
    await failsWith('a', new TransferInterrupted('the tunnel died'));

    view.unmount();
    await act(async () => void (await vi.advanceTimersByTimeAsync(60_000)));

    expect(transfer.runTransfer).toHaveBeenCalledTimes(1);
  });
});

describe('signing out', () => {
  it('keeps the queue instead of draining it on the next pump', async () => {
    const view = await downloading('a', 'b', 'c');

    session.client = null;
    act(() => view.rerender());
    await finishes('a');

    expect(ids(view.result.current.queuedItems)).toEqual(['b', 'c']);
  });

  it('picks the queue back up when the session returns', async () => {
    const view = await downloading('a', 'b');
    session.client = null;
    act(() => view.rerender());
    await finishes('a');

    session.client = fakeClient({});
    act(() => view.rerender());
    await flush();

    expect(transferred()).toEqual(['a', 'b']);
  });
});
