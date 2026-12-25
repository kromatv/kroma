import { beforeEach, expect, it, vi } from 'vitest';
import type { Casting } from './casting';
import { PictureWatch } from './picture-watch';
import { castItem } from './testing';

const REFUSABLE: Casting = {
  item: castItem(),
  stream: { kind: 'direct', contentType: 'video/mp4' },
  choice: { audioIndex: 1, subtitleIndex: null },
  rendition: null,
  textPending: false,
  rung: 0,
  originSec: 0,
  playedAt: null,
  pausedAt: null,
};

beforeEach(() => {
  vi.useFakeTimers({ now: 1_000_000 });
});

it('starts its wait again when the phone slept through it', async () => {
  const late = vi.fn();
  const slept = vi.fn(() => Date.now() + 600_000);
  slept.mockReturnValueOnce(Date.now());
  const watch = new PictureWatch(slept, late);
  watch.follow(REFUSABLE);

  await vi.advanceTimersByTimeAsync(25_000);
  expect(late).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(25_000);

  expect(late).toHaveBeenCalledOnce();
});

it('waits for one title at a time', async () => {
  const late = vi.fn();
  const watch = new PictureWatch(Date.now, late);
  watch.follow(REFUSABLE);
  await vi.advanceTimersByTimeAsync(20_000);
  watch.follow(REFUSABLE);

  await vi.advanceTimersByTimeAsync(20_000);

  expect(late).not.toHaveBeenCalled();
});
