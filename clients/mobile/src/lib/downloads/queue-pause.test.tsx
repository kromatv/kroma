// @vitest-environment jsdom

import { act } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  downloading,
  flush,
  handleSpy,
  resetDownloads,
  running,
  store,
  transfer,
} from './downloads.fixture';

beforeEach(resetDownloads);
afterEach(() => {
  vi.useRealTimers();
});

describe('pausing', () => {
  it('parks the transfer without freeing the running slot', async () => {
    const view = await downloading('a', 'b');
    const handle = handleSpy();
    act(() => {
      running('a').hooks.onTask(handle);
    });

    act(() => view.result.current.pause('a'));
    await flush();

    expect(handle.pause).toHaveBeenCalledTimes(1);
    expect(view.result.current.stateFor('a')).toEqual({ status: 'paused', progress: 0 });
    expect(view.result.current.stateFor('b')).toEqual({ status: 'queued' });
    expect(transfer.runTransfer).toHaveBeenCalledTimes(1);
  });

  it('is remembered for the next launch, and forgotten on resume', async () => {
    const view = await downloading('a');
    act(() => {
      running('a').hooks.onTask(handleSpy());
    });

    act(() => view.result.current.pause('a'));
    act(() => view.result.current.resume('a'));

    expect(store.writePaused.mock.calls).toEqual([[['a']], [[]]]);
  });

  it('resumes the same transfer instead of starting a second one', async () => {
    const view = await downloading('a');
    const handle = handleSpy();
    act(() => {
      running('a').hooks.onTask(handle);
    });
    act(() => view.result.current.pause('a'));

    act(() => view.result.current.resume('a'));
    await flush();

    expect(handle.resume).toHaveBeenCalledTimes(1);
    expect(view.result.current.stateFor('a')).toEqual({ status: 'downloading', progress: 0 });
    expect(transfer.runTransfer).toHaveBeenCalledTimes(1);
  });
});
