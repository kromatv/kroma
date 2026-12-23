// @vitest-environment jsdom

import { fakeClient } from '@kromatv/client/test';
import { act } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  downloading,
  failsWith,
  finishes,
  handleSpy,
  media,
  mounted,
  network,
  resetDownloads,
  running,
  session,
  store,
  trail,
} from './downloads.fixture';
import { CANCELLED, TransferInterrupted } from './transfer-hooks';

beforeEach(resetDownloads);
afterEach(() => {
  vi.useRealTimers();
});

const wait = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

const sinceNow = () => {
  trail.length = 0;
  return trail;
};

const interrupted = () => failsWith('a', new TransferInterrupted('the tunnel died'));

const started = () => trail.filter((step) => step === 'download a').length;

describe('what a launch and a tap leave on the disk', () => {
  it('writes the title down as wanted before its transfer starts', async () => {
    await mounted();
    const log = sinceNow();

    const view = await downloading('a');
    act(() => view.result.current.start(media('b')));

    expect(log).toEqual(['sweep []', 'wanted [a]', 'wanted [a]', 'download a', 'wanted [a b]']);
  });

  it('indexes a finished title, then hands the slot to the next one', async () => {
    await downloading('a', 'b');
    const log = sinceNow();

    await finishes('a');

    expect(log).toEqual(['index [a]', 'paused []', 'wanted [b]', 'wanted [b]', 'download b']);
  });

  it('keeps an interrupted title wanted, first in line', async () => {
    await downloading('a', 'b');
    const log = sinceNow();

    await failsWith('a', new TransferInterrupted('the tunnel died'));
    await wait(5000);

    expect(log).toEqual(['paused []', 'wanted [a b]', 'wanted [a b]', 'download a']);
  });

  it('tells the viewer about a failure before it forgets the title', async () => {
    await downloading('a', 'b');
    const log = sinceNow();

    await failsWith('a', new Error('not a media response: text/html'));

    expect(log).toEqual([
      'alert a: offline.failed',
      'paused []',
      'wanted [b]',
      'wanted [b]',
      'download b',
    ]);
  });

  it('forgets a cancelled title in silence', async () => {
    const view = await downloading('a');
    act(() => {
      running('a').hooks.onTask(handleSpy());
    });
    act(() => view.result.current.pause('a'));
    const log = sinceNow();

    await failsWith('a', new Error(CANCELLED));

    expect(log).toEqual(['paused []', 'wanted []']);
  });

  it('takes a title out of the wanted list as it leaves the queue', async () => {
    const view = await downloading('a', 'b', 'c');
    const log = sinceNow();

    act(() => view.result.current.cancel('b'));

    expect(log).toEqual(['wanted [a c]']);
  });

  it('writes a pause down before it stops the task, and a resume before it restarts it', async () => {
    const view = await downloading('a');
    act(() => {
      running('a').hooks.onTask(handleSpy());
    });
    const log = sinceNow();

    act(() => view.result.current.pause('a'));
    act(() => view.result.current.resume('a'));

    expect(log).toEqual(['paused [a]', 'pause the task', 'paused []', 'resume the task']);
  });

  it('asks for the next title before it lets the phone sleep again', async () => {
    await downloading('a', 'b', 'c');
    act(() => running('a').hooks.onEnded?.('a'));
    await finishes('a');
    const log = sinceNow();

    act(() => running('b').hooks.onProgress(0.1));

    expect(log).toEqual(['prepare c', 'hand back the wake of a']);
  });
});

describe('a title with no transfer to hold', () => {
  it('can be neither paused nor resumed', async () => {
    const view = await downloading('a');
    const log = sinceNow();

    act(() => {
      view.result.current.pause('a');
      view.result.current.resume('a');
      view.result.current.cancel('nowhere');
    });

    expect(log).toEqual([]);
    expect(view.result.current.stateFor('a').status).toBe('downloading');
  });

  it('is not started without a session', async () => {
    session.client = null;
    const view = await mounted();

    act(() => view.result.current.start(media('a')));

    expect(trail).toEqual([]);
    expect(view.result.current.stateFor('a')).toEqual({ status: 'none' });
  });

  it('waits its turn once when it is started twice', async () => {
    const view = await downloading('a', 'b', 'b');

    expect(view.result.current.queuedItems).toHaveLength(1);
  });

  it('can be downloaded when it has a file or a container', async () => {
    const view = await mounted();
    const file = media('a');

    const can = [
      file,
      { ...file, container: '' },
      { ...file, files: [] },
      { ...file, files: [], container: '' },
    ].map(view.result.current.canDownload);

    expect(can).toEqual([true, true, true, false]);
  });
});

describe('the wait before an interrupted title is tried again', () => {
  it.each([
    [1, 5],
    [2, 10],
    [3, 20],
    [4, 40],
    [5, 60],
    [6, 60],
  ])('after failure %i lasts %i seconds', async (failures, seconds) => {
    await downloading('a');
    for (let earlier = 1; earlier < failures; earlier++) {
      // oxlint-disable-next-line no-await-in-loop -- each failure is of the try the one before it led to.
      await interrupted().then(() => wait(60_000));
    }
    await interrupted();
    const before = started();

    await wait(seconds * 1000 - 1);
    const justBefore = started();
    await wait(1);

    expect(justBefore).toBe(before);
    expect(started()).toBe(before + 1);
  });

  it('starts over once bytes flow again', async () => {
    await downloading('a');
    await interrupted();
    await wait(5000);
    await interrupted();
    await wait(10_000);
    act(() => running('a').hooks.onProgress(0.1));
    await interrupted();
    const before = started();

    await wait(5000);

    expect(started()).toBe(before + 1);
  });

  it('does not start over on a progress that says nothing moved', async () => {
    await downloading('a');
    await interrupted();
    await wait(5000);
    act(() => running('a').hooks.onProgress(0));
    await interrupted();
    const before = started();

    await wait(5000);

    expect(started()).toBe(before);
  });

  it('ends early when the network is back, not when it only changed', async () => {
    await downloading('a');
    await interrupted();
    const before = started();

    act(() => network.listener?.({ isConnected: false }));
    const whileOffline = started();
    act(() => network.listener?.({ isConnected: true }));

    expect(whileOffline).toBe(before);
    expect(started()).toBe(before + 1);
  });

  it('stops listening to the network once the provider is gone', async () => {
    const view = await mounted();

    view.unmount();

    expect(network.listener).toBeNull();
  });
});

describe('a transfer that outlives the account it started for', () => {
  it('is indexed for that account', async () => {
    const view = await downloading('a');
    session.account = { serverUrl: 'https://attic', userId: 'u2', kids: false };
    session.client = fakeClient({});
    act(() => view.rerender());

    await finishes('a');

    expect(store.writeIndex).toHaveBeenLastCalledWith([
      expect.objectContaining({ owners: [{ serverUrl: 'https://attic', userId: 'u1' }] }),
    ]);
  });
});
