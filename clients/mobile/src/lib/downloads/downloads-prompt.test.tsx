// @vitest-environment jsdom

import { act } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  downloader,
  media,
  mounted,
  prompt,
  resetDownloads,
  store,
  transfer,
} from './downloads.fixture';

beforeEach(resetDownloads);
afterEach(() => {
  vi.useRealTimers();
});

describe('the notification prompt', () => {
  it('holds a title back until the prompt has its answer', async () => {
    const view = await mounted();
    let answer: (() => void) | undefined;

    prompt.mockImplementationOnce((then) => {
      answer = then;
    });

    act(() => view.result.current.start(media('a')));
    const whileAsking = transfer.runTransfer.mock.calls.length;
    act(() => answer?.());

    expect(whileAsking).toBe(0);
    expect(transfer.runTransfer).toHaveBeenCalledTimes(1);
  });

  it('stays quiet when a launch requeues a title nobody just tapped', async () => {
    store.readWanted.mockResolvedValue([media('a')]);

    await mounted();

    expect(transfer.runTransfer).toHaveBeenCalledTimes(1);
    expect(prompt).not.toHaveBeenCalled();
  });
});

describe('the texts the notification is given', () => {
  it('names the transfer and counts the running ones in the app language', async () => {
    await mounted();

    expect(downloader.setConfig).toHaveBeenCalledWith(
      expect.objectContaining({
        notificationsGrouping: expect.objectContaining({
          texts: expect.objectContaining({
            groupTitle: 'offline.downloads',
            groupText: 'offline.inProgressCount',
          }),
        }),
      }),
    );
  });
});
