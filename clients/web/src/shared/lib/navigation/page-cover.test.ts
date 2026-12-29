import { expect, it, vi } from 'vitest';
import { createPageCover } from './page-cover';

it('lets the next page come at once while nothing holds it', async () => {
  await expect(createPageCover().free()).resolves.toBeUndefined();
});

it('holds the next page for as long as it was told', async () => {
  vi.useFakeTimers();
  const cover = createPageCover();
  const came = vi.fn();

  cover.hold(110);
  void cover.free().then(came);

  await vi.advanceTimersByTimeAsync(109);
  expect(came).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(came).toHaveBeenCalled();
});
