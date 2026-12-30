import type { SmallDownload } from '@kromatv/client/media';
import { fakeClient } from '@kromatv/client/test';
import { act } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  downloading,
  finishes,
  flush,
  media,
  order,
  resetDownloads,
  running,
  session,
  trail,
  transfer,
} from './downloads.fixture';
import { heldTitles } from './smaller/held';

const small = vi.fn<() => Promise<SmallDownload>>();

beforeEach(() => {
  resetDownloads();
  small.mockReset().mockResolvedValue({ offered: true, now: true, bytes: 512 });
  session.client = fakeClient({ media: { download: { small } } });
  session.flags = { lightDownloads: true };
});

async function season(...episodes: string[]) {
  const view = await downloading(...episodes);
  await flush();
  return view;
}

const sizes = () => transfer.runTransfer.mock.calls.map(([, { size }]) => size ?? 'original');

describe('a season taken in the version that is quicker', () => {
  it('comes in the smaller one, episode by episode, with no question', async () => {
    const view = await season('a', 'b');
    const { smaller } = view.result.current;
    await finishes('a');
    await flush();

    expect(smaller).toEqual(new Set(['a']));
    expect(sizes()).toEqual(['small', 'small']);
    expect(small).toHaveBeenCalledTimes(2);
  });

  it('has the next episode made in that version while one comes', async () => {
    await season('a', 'b');

    act(() => running('a').hooks.onProgress(0.1));
    act(() => running('a').hooks.onProgress(0.2));
    await flush();

    expect(order.prepareAhead).toHaveBeenCalledExactlyOnceWith(session.client, {
      item: media('b'),
      audio: null,
      size: 'small',
    });
  });

  it('keeps the phone awake until the next episode is asked for', async () => {
    await season('a', 'b', 'c');
    act(() => running('a').hooks.onEnded?.('a'));
    await finishes('a');
    await flush();
    const before = trail.length;

    act(() => running('b').hooks.onProgress(0.1));
    act(() => running('b').hooks.onProgress(0.2));
    await flush();

    expect(trail.slice(before)).toEqual(['prepare c', 'hand back the wake of a']);
  });

  it('asks for the next episode again after the server was out of reach', async () => {
    await season('a', 'b');
    small.mockRejectedValueOnce(new TypeError('Network request failed'));

    act(() => running('a').hooks.onProgress(0.1));
    await flush();
    const missed = order.prepareAhead.mock.calls.length;
    act(() => running('a').hooks.onProgress(0.2));
    await flush();

    expect([missed, order.prepareAhead.mock.calls.length]).toEqual([0, 1]);
  });

  it('forgets an episode cancelled while the server was asked', async () => {
    let answer: ((said: SmallDownload) => void) | undefined;
    small.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    const view = await season('a');

    act(() => view.result.current.cancel('a'));
    await act(async () => answer?.({ offered: true, now: true }));

    expect(heldTitles(localStorage)).toEqual([]);
    expect(sizes()).toEqual(['original']);
  });
});
