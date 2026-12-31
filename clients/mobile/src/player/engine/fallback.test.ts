// @vitest-environment jsdom

import type { MediaItem } from '@kromatv/client/media';
import { act, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, type MockInstance, vi } from 'vitest';
import {
  CLIENT,
  CONVERTED,
  ITEM,
  playFor,
  player,
  renderHook,
  resetEngineFixture,
  useFixtureEngine,
} from './engine.fixture';

let masters: MockInstance<typeof CLIENT.media.hlsMasterUrl>;

const coded = (codec: string): MediaItem => ({
  ...ITEM,
  video: { codec, width: 3840, height: 2160, hdr: false, bitDepth: 10, hdrFormat: null },
});

const opened = () => player().replaceAsync.mock.calls.filter(([source]) => source).length;

async function open(item: MediaItem, startSec = 0) {
  const hook = renderHook(() => useFixtureEngine(CLIENT, item, startSec));
  await waitFor(() => expect(opened()).toBe(1));
  return hook.result;
}

async function fails() {
  const before = opened();
  act(() => player().emit('statusChange', { status: 'error', error: new Error('no decoder') }));
  return before;
}

async function failsAndRetries() {
  const before = await fails();
  await waitFor(() => expect(opened()).toBe(before + 1));
}

const asked = () => masters.mock.calls.map(([, aac, , , opts]) => [opts?.videoCodecs, aac]);

beforeEach(() => {
  resetEngineFixture();
  masters = vi.spyOn(CLIENT.media, 'hlsMasterUrl');
});

describe('a title that will not play', () => {
  it('stops asking for AV1 once the phone has turned an AV1 file down', async () => {
    await open(coded('av1'));

    await failsAndRetries();

    expect(asked()).toEqual([[['hevc', 'h264'], false]]);
  });

  it('gives up its AV1 copy before its sound', async () => {
    const engine = await open(coded('av1'));
    act(() => engine.current.setAudio(1));
    await waitFor(() => expect(opened()).toBe(2));

    await failsAndRetries();
    await failsAndRetries();

    expect(asked()).toEqual([
      [['hevc', 'h264', 'av1'], false],
      [['hevc', 'h264'], false],
      [['hevc', 'h264'], true],
    ]);
  });

  it('goes straight to AAC for a picture that is not AV1', async () => {
    await open(coded('hevc'));

    await failsAndRetries();
    await failsAndRetries();

    expect(asked().map(([, aac]) => aac)).toEqual([false, true]);
  });

  it('has nothing left to try for a sound that already came as AAC', async () => {
    const engine = await open(coded('h264'));
    act(() => engine.current.setAudio(CONVERTED));
    await waitFor(() => expect(opened()).toBe(2));

    await fails();

    expect(engine.current.failed).toBe(true);
    expect(asked().map(([, aac]) => aac)).toEqual([true]);
  });

  it('copies the next sound again after one that had to be AAC', async () => {
    const engine = await open(coded('hevc'));
    act(() => engine.current.setAudio(CONVERTED));
    await waitFor(() => expect(opened()).toBe(2));

    act(() => engine.current.setAudio(1));
    await waitFor(() => expect(opened()).toBe(3));

    expect(asked().map(([, aac]) => aac)).toEqual([true, false]);
  });

  it('asks for an H.264 picture last, for a phone that cannot draw this H.265', async () => {
    await open(coded('hevc'));

    await failsAndRetries();
    await failsAndRetries();
    await failsAndRetries();

    expect(asked().at(-1)).toEqual([['h264', 'av1'], true]);
  });

  it('says so once nothing is left to try', async () => {
    const engine = await open(coded('h264'));
    await failsAndRetries();
    await failsAndRetries();

    await fails();

    expect(engine.current.failed).toBe(true);
    expect(opened()).toBe(3);
  });

  it('ignores the refusal of a file it already moved on from', async () => {
    const refusals: ((error: Error) => void)[] = [];
    const engine = await open(coded('hevc'));
    player().replaceAsync.mockReturnValueOnce(new Promise((_, reject) => refusals.push(reject)));
    act(() => engine.current.setFilter('night'));
    await waitFor(() => expect(refusals).toHaveLength(1));
    act(() => engine.current.setFilter('off'));
    await waitFor(() => expect(opened()).toBe(3));

    await act(() => Promise.resolve(refusals.forEach((refuse) => refuse(new Error('late')))));

    expect(engine.current.failed).toBe(false);
  });

  it('asks for AAC last when nobody probed its picture', async () => {
    const engine = await open({ ...ITEM, video: null });
    await failsAndRetries();
    await failsAndRetries();

    await fails();

    expect(asked().map(([, aac]) => aac)).toEqual([false, true]);
    expect(engine.current.failed).toBe(true);
  });

  it('never goes back to a file that failed', async () => {
    const engine = await open(coded('av1'));
    await failsAndRetries();

    act(() => engine.current.setFilter('night'));
    await waitFor(() => expect(opened()).toBe(3));
    act(() => engine.current.setFilter('off'));

    await waitFor(() => expect(opened()).toBe(4));
    expect(engine.current.mode).toBe('master');
  });

  it('goes on from where the server’s copy had got to', async () => {
    await open(coded('av1'), 900);
    await failsAndRetries();
    await playFor(20);

    await failsAndRetries();

    expect(masters.mock.calls[1]?.[2]).toBe(920);
  });

  it('keeps the place it was opened at when the file fails before it starts', async () => {
    await open(coded('av1'), 3600);

    await failsAndRetries();

    expect(masters.mock.calls[0]?.[2]).toBe(3600);
  });
});
