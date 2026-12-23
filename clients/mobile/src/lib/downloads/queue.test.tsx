// @vitest-environment jsdom

import { act } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  alert,
  downloading,
  entryFor,
  failsWith,
  finishes,
  handleSpy,
  ids,
  media,
  mounted,
  order,
  resetDownloads,
  running,
  session,
  store,
  transfer,
} from './downloads.fixture';
import { CANCELLED } from './transfer-hooks';

beforeEach(resetDownloads);
afterEach(() => {
  vi.useRealTimers();
});

describe('the download queue', () => {
  it('runs one title and parks the rest', async () => {
    const view = await mounted();

    act(() => {
      view.result.current.start(media('a'));
      view.result.current.start(media('b'));
      view.result.current.start(media('c'));
    });

    expect(transfer.runTransfer).toHaveBeenCalledTimes(1);
    expect(view.result.current.stateFor('a')).toEqual({ status: 'downloading', progress: 0 });
    expect(ids(view.result.current.queuedItems)).toEqual(['b', 'c']);
  });

  it('is one shorter every time a transfer settles', async () => {
    const view = await downloading('a', 'b', 'c');

    await finishes('a');

    expect(ids(view.result.current.queuedItems)).toEqual(['c']);
    expect(view.result.current.stateFor('b')).toEqual({ status: 'downloading', progress: 0 });
    expect(view.result.current.stateFor('a')).toEqual({
      status: 'done',
      entry: expect.objectContaining({ itemId: 'a' }),
    });
  });

  it('drains to empty rather than spinning when every title has run', async () => {
    const view = await downloading('a', 'b');

    await finishes('a');
    await finishes('b');

    expect(view.result.current.queuedItems).toEqual([]);
    expect(transfer.runTransfer).toHaveBeenCalledTimes(2);
    expect(ids(view.result.current.entries.map((e) => e.item))).toEqual(['a', 'b']);
  });

  it('never runs one title twice, however often it is started', async () => {
    const view = await mounted();

    act(() => {
      view.result.current.start(media('a'));
      view.result.current.start(media('a'));
      view.result.current.start(media('a'));
    });

    expect(transfer.runTransfer).toHaveBeenCalledTimes(1);
    expect(view.result.current.queuedItems).toEqual([]);
  });

  it('refuses a title already in the index', async () => {
    store.readIndex.mockResolvedValue([entryFor('a')]);
    const view = await mounted();

    act(() => view.result.current.start(media('a')));

    expect(transfer.runTransfer).not.toHaveBeenCalled();
  });
});

describe('the title next in the queue', () => {
  it('is asked of the server once the running title moves bytes, and only once', async () => {
    await downloading('a', 'b', 'c');

    act(() => running('a').hooks.onProgress(0.1));
    act(() => running('a').hooks.onProgress(0.2));

    expect(order.prepareAhead).toHaveBeenCalledTimes(1);
    expect(order.prepareAhead).toHaveBeenCalledWith(session.client, {
      item: media('b'),
      audio: null,
    });
  });

  it('is not asked for when nothing waits behind the running title', async () => {
    await downloading('a');

    act(() => running('a').hooks.onProgress(0.1));

    expect(order.prepareAhead).not.toHaveBeenCalled();
  });
});

describe('cancelling', () => {
  it('drops a queued title and leaves the running one alone', async () => {
    const view = await downloading('a', 'b');

    act(() => view.result.current.cancel('b'));

    expect(view.result.current.stateFor('b')).toEqual({ status: 'none' });
    expect(view.result.current.stateFor('a')).toEqual({ status: 'downloading', progress: 0 });
  });

  it('is honoured by a transfer that only later gets a handle', async () => {
    const view = await downloading('a');

    act(() => view.result.current.cancel('a'));

    const handle = handleSpy();
    expect(running('a').hooks.onTask(handle)).toBe(false);
    expect(handle.cancel).not.toHaveBeenCalled();
  });

  it('is consumed once, so the next attempt at the same title survives', async () => {
    const view = await downloading('a');
    act(() => view.result.current.cancel('a'));
    running('a').hooks.onTask(handleSpy());

    await failsWith('a', new Error(CANCELLED));
    act(() => view.result.current.start(media('a')));

    expect(running('a').hooks.onTask(handleSpy())).toBe(true);
    expect(transfer.runTransfer).toHaveBeenCalledTimes(2);
  });

  it('leaves nothing behind and alerts nobody', async () => {
    const view = await downloading('a', 'b');
    const handle = handleSpy();
    act(() => {
      running('a').hooks.onTask(handle);
    });

    act(() => view.result.current.cancel('a'));
    await failsWith('a', new Error(CANCELLED));

    expect(handle.cancel).toHaveBeenCalledTimes(1);
    expect(alert).not.toHaveBeenCalled();
    expect(view.result.current.entries).toEqual([]);
    expect(view.result.current.stateFor('a')).toEqual({ status: 'none' });
    expect(view.result.current.stateFor('b')).toEqual({ status: 'downloading', progress: 0 });
  });
});

describe('a failed transfer', () => {
  it('alerts the viewer and hands the slot to the next title', async () => {
    const view = await downloading('a', 'b');

    await failsWith('a', new Error('not a media response: text/html'));

    expect(alert).toHaveBeenCalledTimes(1);
    expect(view.result.current.stateFor('a')).toEqual({ status: 'none' });
    expect(view.result.current.stateFor('b')).toEqual({ status: 'downloading', progress: 0 });
    expect(view.result.current.queuedItems).toEqual([]);
  });
});
