import { act } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  downloading,
  failsWith,
  finishes,
  handleSpy,
  media,
  resetDownloads,
  running,
} from './downloads.fixture';
import { hold } from './smaller/held';
import { CANCELLED, TransferInterrupted } from './transfer-hooks';

const { lineSpeed } = await import('./pace/line');

beforeEach(resetDownloads);

const MB = 2 ** 20;
const ANN = { serverUrl: 'https://attic', userId: 'ann' };

/** The title `id` moves by ten megabytes a second, up to `megabytes`. */
function moves(id: string, megabytes: number) {
  act(() => {
    for (let done = 0; done <= megabytes; done += 10) {
      running(id).hooks.onBytes?.({ done: done * MB, total: 100 * MB });
      vi.advanceTimersByTime(1000);
    }
  });
}

async function measured(...started: string[]) {
  const view = await downloading(...started);
  const { pace } = view.result.current;
  pace.subscribe(() => undefined);
  moves('a', 50);
  return { view, read: pace.read };
}

const secondLater = () =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(1000);
  });

describe('the pace of the queue', () => {
  it('counts the bytes of the title that runs', async () => {
    const { read } = await measured('a', 'b');

    expect(read().carried).toEqual({ a: { done: 50 * MB, total: 100 * MB } });
    expect(read().rate).toBeCloseTo((50 * MB) / 6);
  });

  it('keeps its speed and what was carried for the next title', async () => {
    const { read } = await measured('a', 'b');
    const { rate } = read();

    await finishes('a');
    await vi.advanceTimersByTimeAsync(20_000);

    expect(read()).toEqual({ rate, carried: { a: { done: 50 * MB, total: 100 * MB } } });
  });

  it.each([
    ['finished', () => finishes('a')],
    ['was cancelled', () => failsWith('a', new Error(CANCELLED))],
  ])('forgets what was carried once the last title %s', async (_how, end) => {
    const { read } = await measured('a');

    await end();
    await secondLater();

    expect(read().carried).toEqual({});
  });

  it.each([
    ['failed', () => failsWith('a', new Error('refused'))],
    ['was cancelled', () => failsWith('a', new Error(CANCELLED))],
  ])('counts no byte of a title that %s', async (_how, end) => {
    const { read } = await measured('a', 'b');

    await end();
    await secondLater();

    expect(read().carried).toEqual({});
  });

  it('hears nothing more of a title once it was cancelled', async () => {
    const { view, read } = await measured('a', 'b');
    const { hooks } = running('a');
    await failsWith('a', new Error(CANCELLED));

    act(() => {
      hooks.onBytes?.({ done: 60 * MB, total: 100 * MB });
      hooks.onProgress(0.6);
    });
    await secondLater();

    expect(read().carried).toEqual({});
    expect(view.result.current.stateFor('a')).toEqual({ status: 'none' });
  });

  it('measures again once the network was lost', async () => {
    const { read } = await measured('a', 'b');

    await failsWith('a', new TransferInterrupted('the network went'));
    await secondLater();

    expect(read()).toEqual({ rate: null, carried: { a: { done: 50 * MB, total: 100 * MB } } });
  });

  it('counts no byte of a title cancelled while it waits for the network', async () => {
    const { view, read } = await measured('a', 'b');
    await failsWith('a', new TransferInterrupted('the network went'));

    act(() => view.result.current.cancel('a'));
    await secondLater();

    expect(read().carried).toEqual({});
  });

  it('does not slow down while a title is paused', async () => {
    const { view, read } = await measured('a');
    const { rate } = read();
    act(() => {
      running('a').hooks.onTask(handleSpy());
    });

    act(() => view.result.current.pause('a'));
    await vi.advanceTimersByTimeAsync(20_000);

    expect(read().rate).toBe(rate);
  });

  it('tells how long the next title takes at the speed of the one that arrived', async () => {
    await measured('a');

    await finishes('a');
    await secondLater();

    expect(await lineSpeed(localStorage)).toBeCloseTo((50 * MB) / 6);
  });

  it('does not take the speed of a smaller title for the one of the line', async () => {
    hold(localStorage, { ...ANN, item: media('a'), made: true });
    await measured('a');

    await finishes('a');
    await secondLater();

    expect(await lineSpeed(localStorage)).toBeNull();
  });
});
