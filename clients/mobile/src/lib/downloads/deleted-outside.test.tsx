import { act } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { appIs } from '#mobile/lib/phone-screen.fixture';
import { flush, mounted, owned, resetDownloads, store } from './downloads.fixture';

async function returnsFromSettingsWithout(...deleted: string[]) {
  act(() => appIs('hidden'));
  await flush();
  store.deletedOutside.mockResolvedValue(deleted);
  act(() => appIs('visible'));
  await flush();
}

beforeEach(() => {
  resetDownloads();
  store.deletedOutside.mockResolvedValue([]);
  store.readIndex.mockResolvedValue([owned('a', 'u1'), owned('b', 'u1', 'u2')]);
});

describe('a video deleted in the phone’s settings', () => {
  it('leaves the downloads of every account when the app is back on screen', async () => {
    const view = await mounted();

    await returnsFromSettingsWithout('b');

    expect(view.result.current.everyone.map((e) => e.itemId)).toEqual(['a']);
    expect(store.writeIndex).toHaveBeenLastCalledWith([owned('a', 'u1')]);
  });

  it('takes its poster and its subtitles with it', async () => {
    await mounted();

    await returnsFromSettingsWithout('b');

    expect(store.deleteEntryFiles).toHaveBeenCalledExactlyOnceWith(owned('b', 'u1', 'u2'));
  });

  it('changes nothing in the list when none was deleted', async () => {
    const view = await mounted();
    store.writeIndex.mockClear();

    await returnsFromSettingsWithout();

    expect(view.result.current.everyone.map((e) => e.itemId)).toEqual(['a', 'b']);
    expect(store.writeIndex).not.toHaveBeenCalled();
  });
});
