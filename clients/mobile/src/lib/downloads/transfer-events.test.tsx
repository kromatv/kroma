import { act } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  downloader,
  downloading,
  entryFor,
  failsWith,
  flush,
  media,
  resetDownloads,
  running,
} from './downloads.fixture';

beforeEach(resetDownloads);

describe('a title that ends while iOS has the app in the background', () => {
  it('keeps the wake until the next title moves bytes', async () => {
    await downloading('a', 'b');

    act(() => running('a').hooks.onEnded?.('a'));
    await act(async () => running('a').settle(entryFor('a')));
    await flush();
    const beforeNext = downloader.completeHandler.mock.calls.length;
    act(() => running('b').hooks.onProgress(0.1));

    expect(beforeNext).toBe(0);
    expect(downloader.completeHandler).toHaveBeenCalledWith('a');
  });
});

describe('a title the server prepares first', () => {
  it('shows as preparing, with the server progress, until its bytes flow', async () => {
    const view = await downloading('a');

    act(() => running('a').hooks.onPreparing?.(0.4));
    const whilePreparing = view.result.current.downloading;
    const stateThen = view.result.current.stateFor('a');
    act(() => running('a').hooks.onProgress(0.1));

    expect(whilePreparing).toEqual([{ item: media('a'), progress: 0.4, mode: 'preparing' }]);
    expect(stateThen).toEqual({ status: 'preparing', progress: 0.4 });
    expect(view.result.current.downloading).toEqual([
      { item: media('a'), progress: 0.1, mode: 'downloading' },
    ]);
  });

  it('shows no progress while the server cannot tell how far it is', async () => {
    const view = await downloading('a');

    act(() => running('a').hooks.onPreparing?.(null));

    expect(view.result.current.downloading).toEqual([
      { item: media('a'), progress: -1, mode: 'preparing' },
    ]);
  });

  it('is no longer preparing once the transfer fails', async () => {
    const view = await downloading('a');
    act(() => running('a').hooks.onPreparing?.(0.2));

    await failsWith('a', new Error('refused'));
    act(() => view.result.current.start(media('a')));

    expect(view.result.current.downloading).toEqual([
      { item: media('a'), progress: 0, mode: 'downloading' },
    ]);
  });
});
