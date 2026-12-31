import { fakeClient } from '@kromatv/client/test';
import { act } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { appIs } from '#mobile/lib/phone-screen.fixture';
import {
  downloader,
  entryFor,
  finishes,
  flush,
  lanes,
  media,
  mount,
  mounted,
  order,
  owned,
  platformTask,
  resetDownloads,
  session,
  store,
  trail,
  transfer,
  transferred,
} from './downloads.fixture';
import { LaneTasks } from './lanes/lane-tasks';

beforeEach(resetDownloads);

const adoptable = (id: string) => ({
  item: media(id),
  fileUri: `file:///docs/${id}.mp4`,
  raw: true,
  estimatedTotal: 100,
});

describe('a list of downloads the phone cannot read', () => {
  it('costs no file on the phone', async () => {
    appIs('visible');
    store.readIndex.mockRejectedValue(new Error('cut short'));

    const view = await mounted();

    expect(view.result.current.entries).toEqual([]);
    expect(store.sweepOrphans).not.toHaveBeenCalled();
  });

  it('is waited for while the phone is locked, and joins what finished meanwhile', async () => {
    appIs('hidden');
    store.readIndex.mockRejectedValueOnce(new Error('locked'));
    store.readIndex.mockResolvedValue([owned('a', 'u1')]);
    downloader.getExistingDownloadTasks.mockResolvedValue([platformTask('b', 'DONE', [100, 100])]);
    order.transferMetaOf.mockReturnValue(adoptable('b'));

    const view = await mounted();
    await finishes('b');
    act(() => appIs('visible'));
    await flush();

    expect(view.result.current.entries.map(({ itemId }) => itemId)).toEqual(['a', 'b']);
    expect(store.writeIndex).toHaveBeenCalledExactlyOnceWith([
      expect.objectContaining({ itemId: 'a' }),
      expect.objectContaining({ itemId: 'b' }),
    ]);
  });
});

describe('a transfer the platform kept alive', () => {
  it('is adopted rather than started again from the wanted list', async () => {
    downloader.getExistingDownloadTasks.mockResolvedValue([
      platformTask('a', 'DOWNLOADING', [50, 100]),
    ]);
    order.transferMetaOf.mockReturnValue(adoptable('a'));
    store.readWanted.mockResolvedValue([media('a')]);

    const view = await mounted();

    expect(transfer.adoptTransfer).toHaveBeenCalledTimes(1);
    expect(transfer.runTransfer).not.toHaveBeenCalled();
    expect(view.result.current.stateFor('a')).toEqual({ status: 'downloading', progress: 0.5 });
  });

  it('is adopted once even when the platform reports it twice', async () => {
    downloader.getExistingDownloadTasks.mockResolvedValue([
      platformTask('a', 'DOWNLOADING', [10, 100]),
      platformTask('a', 'DOWNLOADING', [60, 100]),
    ]);
    order.transferMetaOf.mockReturnValue(adoptable('a'));

    const view = await mounted();

    expect(transfer.adoptTransfer).toHaveBeenCalledTimes(1);
    expect(view.result.current.stateFor('a')).toEqual({ status: 'downloading', progress: 0.1 });
  });

  it('goes on by itself when it comes back paused without the viewer pausing it', async () => {
    const task = platformTask('a', 'PAUSED', [50, 100]);
    downloader.getExistingDownloadTasks.mockResolvedValue([task]);
    order.transferMetaOf.mockReturnValue(adoptable('a'));

    const view = await mounted();

    expect(task.resume).toHaveBeenCalledTimes(1);
    expect(view.result.current.stateFor('a')).toEqual({ status: 'downloading', progress: 0.5 });
  });

  it('stays parked when the viewer paused it before the app went away', async () => {
    const task = platformTask('a', 'PAUSED', [50, 100]);
    downloader.getExistingDownloadTasks.mockResolvedValue([task]);
    order.transferMetaOf.mockReturnValue(adoptable('a'));
    store.readPaused.mockResolvedValue(['a']);

    const view = await mounted();

    expect(task.resume).not.toHaveBeenCalled();
    expect(view.result.current.stateFor('a')).toEqual({ status: 'paused', progress: 0.5 });
  });

  it('leaves a title the platform lost to the wanted list', async () => {
    store.readWanted.mockResolvedValue([media('a')]);

    const view = await mounted();

    expect(transfer.adoptTransfer).not.toHaveBeenCalled();
    expect(transfer.runTransfer).toHaveBeenCalledTimes(1);
    expect(view.result.current.stateFor('a')).toEqual({ status: 'downloading', progress: 0 });
  });
});

const leftInLanes = (id: string) => ({
  meta: { ...adoptable(id), raw: false, cut: { lanes: 2, stripe: 100 } },
  ids: [`${id}~0`, `${id}~1`],
  task: new LaneTasks(id, [], 60),
});

describe('a transfer several connections were carrying', () => {
  it('is adopted as one, with its files, and the lanes of no such transfer are stopped', async () => {
    const [ours, stray] = [
      platformTask('a~1', 'DOWNLOADING', [10, 0]),
      platformTask('b~0', 'DOWNLOADING', [10, 0]),
    ];
    downloader.getExistingDownloadTasks.mockResolvedValue([ours, stray]);
    lanes.lanesLeft.mockResolvedValue([leftInLanes('a')]);
    order.transferMetaOf.mockReturnValue(null);

    const view = await mounted();

    expect(transfer.adoptTransfer).toHaveBeenCalledTimes(1);
    expect(ours.stop).not.toHaveBeenCalled();
    expect(stray.stop).toHaveBeenCalledTimes(1);
    expect(trail).toContain(
      'sweep [file:///docs/a.mp4 file:///docs/a.mp4.plan file:///docs/a.mp4.lane0 file:///docs/a.mp4.lane1]',
    );
    expect(view.result.current.stateFor('a')).toEqual({ status: 'downloading', progress: -1 });
  });

  it('is left to the sweep when its title is on the phone already', async () => {
    lanes.lanesLeft.mockResolvedValue([leftInLanes('a')]);
    store.readIndex.mockResolvedValue([owned('a', 'u1')]);

    await mounted();

    expect(transfer.adoptTransfer).not.toHaveBeenCalled();
    expect(trail).toContain('sweep []');
  });
});

describe('a title adopted while it is still queued', () => {
  it('leaves the queue instead of downloading a second time', async () => {
    downloader.getExistingDownloadTasks.mockResolvedValue([
      platformTask('b', 'DOWNLOADING', [10, 100]),
    ]);
    order.transferMetaOf.mockReturnValue(adoptable('b'));

    const view = mount();
    act(() => {
      view.result.current.start(media('a'));
      view.result.current.start(media('b'));
    });
    await flush();
    await flush();

    await finishes('b');
    await finishes('a');

    expect(transfer.adoptTransfer).toHaveBeenCalledTimes(1);
    expect(transferred()).toEqual(['a']);
    expect(view.result.current.queuedItems).toEqual([]);
  });
});

describe('what a launch does with the tasks the platform still holds', () => {
  it('adopts them before it sweeps the files nobody claims, then restarts the rest', async () => {
    downloader.getExistingDownloadTasks.mockResolvedValue([
      platformTask('a', 'DOWNLOADING', [50, 100]),
    ]);
    order.transferMetaOf.mockReturnValue(adoptable('a'));
    store.readWanted.mockResolvedValue([media('a'), media('b')]);

    await mounted();

    expect(trail).toEqual(['wanted [a]', 'adopt a', 'sweep [file:///docs/a.mp4]', 'wanted [a b]']);
  });

  it.each([
    { whose: 'another app’s', state: 'DOWNLOADING', meta: null, stored: [] },
    { whose: 'a failed', state: 'FAILED', meta: adoptable('a'), stored: [] },
    { whose: 'a downloaded', state: 'DONE', meta: adoptable('a'), stored: [entryFor('a')] },
  ])('stops $whose task', async ({ state, meta, stored }) => {
    const task = platformTask('a', state, [50, 100]);
    downloader.getExistingDownloadTasks.mockResolvedValue([task]);
    order.transferMetaOf.mockReturnValue(meta);
    store.readIndex.mockResolvedValue(stored);

    await mounted();

    expect(task.stop).toHaveBeenCalledTimes(1);
    expect(transfer.adoptTransfer).not.toHaveBeenCalled();
  });

  it.each([
    ['nothing while the size is unknown', [50, 0], -1],
    ['not quite all of a finished file', [100, 100], 0.99],
  ] as const)('shows %s', async (_what, [downloaded, total], progress) => {
    downloader.getExistingDownloadTasks.mockResolvedValue([
      platformTask('a', 'DONE', [downloaded, total]),
    ]);
    order.transferMetaOf.mockReturnValue(adoptable('a'));

    const view = await mounted();

    expect(view.result.current.stateFor('a')).toEqual({ status: 'downloading', progress });
  });

  it('restarts the wanted titles when the platform cannot list its tasks', async () => {
    downloader.getExistingDownloadTasks.mockRejectedValue(new Error('no downloader'));
    store.readWanted.mockResolvedValue([media('a')]);

    await mounted();

    expect(transferred()).toEqual(['a']);
  });

  it('does not download again a wanted title that is on the phone', async () => {
    store.readIndex.mockResolvedValue([owned('a', 'u1')]);
    store.readWanted.mockResolvedValue([media('a')]);

    await mounted();

    expect(transferred()).toEqual([]);
  });

  it('happens once, whatever the session does afterwards', async () => {
    const view = await mounted();
    session.client = fakeClient({});

    act(() => view.rerender());
    await flush();

    expect(store.sweepOrphans).toHaveBeenCalledTimes(1);
  });
});
