import { act } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ADULT,
  downloading,
  entryFor,
  finishes,
  flush,
  media,
  mount,
  mounted,
  owned,
  resetDownloads,
  session,
  store,
  transfer,
} from './downloads.fixture';
import type { DownloadEntry } from './store';

beforeEach(resetDownloads);

describe('downloads belong to an account', () => {
  it('hides a download another account made on the phone', async () => {
    store.readIndex.mockResolvedValue([owned('a', 'u2')]);

    const view = await mounted();

    expect(view.result.current.entries).toEqual([]);
    expect(view.result.current.stateFor('a')).toEqual({ status: 'none' });
  });

  it('hides a download the same account id made on another server', async () => {
    store.readIndex.mockResolvedValue([owned('a', 'u1')]);
    session.account = { ...ADULT, serverUrl: 'https://cellar' };

    const view = await mounted();

    expect(view.result.current.entries).toEqual([]);
  });

  it('leaves a download from before owners to the first account that is not a Kids one', async () => {
    store.readIndex.mockResolvedValue([entryFor('a')]);
    session.account = { ...ADULT, userId: 'k1', kids: true };

    const kids = await mounted();
    const seenByKids = kids.result.current.entries.length;
    kids.unmount();
    session.account = ADULT;
    const adult = await mounted();

    expect(seenByKids).toBe(0);
    expect(adult.result.current.entries.map((e) => e.owners)).toEqual([
      [{ serverUrl: 'https://attic', userId: 'u1' }],
    ]);
  });

  it('keeps the file of a removed download that another account still owns', async () => {
    store.readIndex.mockResolvedValue([owned('a', 'u1', 'u2')]);
    const view = await mounted();

    await act(() => view.result.current.remove('a'));

    expect(store.deleteEntryFiles).not.toHaveBeenCalled();
    expect(store.writeIndex).toHaveBeenLastCalledWith([owned('a', 'u2')]);
  });

  it('deletes the file of a removed download nobody else owns', async () => {
    store.readIndex.mockResolvedValue([owned('a', 'u1')]);
    const view = await mounted();

    await act(() => view.result.current.remove('a'));

    expect(store.deleteEntryFiles).toHaveBeenCalledWith(owned('a', 'u1'));
  });

  it('keeps for nobody what a signed-out phone finishes downloading', async () => {
    store.readIndex.mockResolvedValue([entryFor('b')]);
    session.account = null;
    const view = await downloading('a', 'b');

    await finishes('a');

    expect(store.writeIndex).toHaveBeenLastCalledWith([entryFor('b'), entryFor('a')]);
    expect(view.result.current.entries).toEqual([]);
  });

  it('keeps the downloads of an index read after a new one ended', async () => {
    const read = vi.fn<(land: (index: DownloadEntry[]) => void) => void>();
    store.readIndex.mockReturnValueOnce(new Promise(read));
    const view = mount();
    await flush();
    act(() => view.result.current.start(media('a')));
    await finishes('a');

    read.mock.calls[0]?.[0]([owned('b', 'u1'), owned('a', 'u2')]);
    await flush();

    expect(store.writeIndex).toHaveBeenLastCalledWith([owned('b', 'u1'), owned('a', 'u1')]);
    expect(view.result.current.everyone.map((e) => e.itemId)).toEqual(['b', 'a']);
  });

  it('lists every download on the phone, whoever owns it', async () => {
    store.readIndex.mockResolvedValue([owned('a', 'u1'), owned('b', 'u2')]);

    const view = await mounted();

    expect(view.result.current.everyone.map((e) => e.itemId)).toEqual(['a', 'b']);
  });

  it('drops a download for all its owners and deletes its files', async () => {
    store.readIndex.mockResolvedValue([owned('a', 'u1', 'u2'), owned('b', 'u2')]);
    const view = await mounted();

    await act(() => view.result.current.drop(['b']));

    expect(store.deleteEntryFiles).toHaveBeenCalledWith(owned('b', 'u2'));
    expect(store.writeIndex).toHaveBeenLastCalledWith([owned('a', 'u1', 'u2')]);
    expect(view.result.current.everyone.map((e) => e.itemId)).toEqual(['a']);
  });

  it('gives a title already on the phone to the account that asks, with no transfer', async () => {
    store.readIndex.mockResolvedValue([owned('a', 'u2'), owned('b', 'u2')]);
    const view = await mounted();

    act(() => view.result.current.start(media('a')));

    expect(transfer.runTransfer).not.toHaveBeenCalled();
    expect(view.result.current.stateFor('a').status).toBe('done');
  });
});
