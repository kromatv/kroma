import { act } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  ADULT,
  alert,
  entryFor,
  failsWith,
  finishes,
  flush,
  handleSpy,
  ids,
  media,
  mounted,
  owned,
  resetDownloads,
  running,
  session,
  store,
  transferred,
} from './downloads.fixture';
import { CANCELLED } from './transfer-hooks';

beforeEach(resetDownloads);

const planOf = (take: string[], taken = take) => ({ take: take.map(media), drop: [], taken });

/** Mounts the provider with these titles taken by the phone itself. */
async function taking(...titles: string[]) {
  const view = await mounted();
  await act(() => view.result.current.ahead.follow(planOf(titles)));
  return view;
}

const cancelled = (id: string) => failsWith(id, new Error(CANCELLED));

describe('a title the phone takes by itself', () => {
  it('downloads without asking the viewer anything, and is remembered as its own', async () => {
    const view = await taking('a', 'b');

    await finishes('a');

    expect(transferred()).toEqual(['a', 'b']);
    expect(view.result.current.ahead.taken).toEqual(['a', 'b']);
    expect(view.result.current.entries.map(({ itemId }) => itemId)).toEqual(['a']);
  });

  it('makes way for a title downloaded by hand', async () => {
    const view = await taking('a', 'b');
    const handle = handleSpy();
    running('a').hooks.onTask(handle);

    act(() => view.result.current.start(media('mine')));
    await cancelled('a');

    expect(handle.cancel).toHaveBeenCalledOnce();
    expect(transferred()).toEqual(['a', 'mine']);
    expect(view.result.current.queuedItems).toEqual([]);
    expect(view.result.current.ahead.taken).toEqual([]);
  });

  it('starts again as the viewer’s when a season is downloaded over it', async () => {
    const view = await taking('b', 'c');

    act(() => ['a', 'b', 'c'].forEach((id) => view.result.current.start(media(id))));
    await cancelled('b');

    expect(transferred()).toEqual(['b', 'a']);
    expect(ids(view.result.current.queuedItems)).toEqual(['b', 'c']);
    expect(view.result.current.ahead.taken).toEqual([]);

    await finishes('a');

    expect(transferred()).toEqual(['b', 'a', 'b']);
  });

  it('is the viewer’s once they ask for it, on the phone or on its way', async () => {
    const view = await taking('a', 'b');
    await finishes('a');

    act(() => view.result.current.start(media('b')));
    act(() => view.result.current.start(media('a')));

    expect(view.result.current.ahead.taken).toEqual([]);
    expect(view.result.current.stateFor('b').status).toBe('downloading');
  });

  it('fails without a word', async () => {
    const view = await taking('a');

    await failsWith('a', new Error('no such file'));

    expect(alert).not.toHaveBeenCalled();
    expect(view.result.current.ahead.taken).toEqual(['a']);
  });

  it('leaves the phone when the plan drops it, unless another account has it', async () => {
    store.readIndex.mockResolvedValue([owned('a', 'u1'), owned('b', 'u1', 'u2')]);
    const view = await mounted();

    const drop = view.result.current.entries;
    await act(() => view.result.current.ahead.follow({ take: [], drop, taken: [] }));

    expect(view.result.current.entries).toEqual([]);
    expect(view.result.current.everyone.map(({ itemId }) => itemId)).toEqual(['b']);
    expect(store.deleteEntryFiles).toHaveBeenCalledOnce();
  });
});

describe('the room for what the phone takes by itself', () => {
  it('leaves what is on the phone to the viewer when it is turned off', async () => {
    const view = await taking('a', 'b');
    await finishes('a');
    act(() => view.result.current.ahead.setRoom(10));

    act(() => view.result.current.ahead.setRoom(0));
    await cancelled('b');

    expect(view.result.current.ahead).toMatchObject({ room: 0, taken: [] });
    expect(view.result.current.entries.map(({ itemId }) => itemId)).toEqual(['a']);
    expect(view.result.current.downloading).toEqual([]);
  });

  it('is still the one chosen after a new launch, with what was taken', async () => {
    const first = await taking('a');
    act(() => first.result.current.ahead.setRoom(20));
    first.unmount();
    store.readIndex.mockResolvedValue([entryFor('a')]);

    const view = await mounted();

    expect(view.result.current.ahead).toMatchObject({ room: 20, taken: ['a'] });
  });
});

describe('the titles taken for an account', () => {
  it('are not those of the next one to sign in', async () => {
    const view = await taking('a');

    session.account = { ...ADULT, userId: 'u2' };
    view.rerender();
    await flush();

    expect(view.result.current.ahead.taken).toEqual([]);
  });

  it('are none while nobody is signed in', async () => {
    session.account = null;

    const view = await taking('a');

    expect(view.result.current.ahead.taken).toEqual([]);
  });
});
