import type { KromaClient } from '@kromatv/client';
import { fakeClient } from '@kromatv/client/test';
import { describe, expect, it, vi } from 'vitest';
import { movie } from '#tv/shared/playback/engine.fixture';
import { askWhereLeft, whereLeft } from '#tv/shared/playback/where-left';

const ITEM = movie('m1');

type ItemProgress = KromaClient['playback']['itemProgress'];

const signedIn = (itemProgress: ItemProgress) =>
  Object.assign(fakeClient({ playback: { itemProgress } }), { hasAuth: true });

const leftAt = (positionMs: number) => async () => ({
  itemId: ITEM.id,
  positionMs,
  durationMs: 360_000,
  updatedAt: '2026-01-01T00:00:00Z',
});

describe('where the viewer left a title', () => {
  it('is what the server says, in seconds', async () => {
    expect(await whereLeft(signedIn(leftAt(90_000)), ITEM, 100)).toBe(90);
  });

  it('is its beginning when hardly any of it was watched', async () => {
    expect(await whereLeft(signedIn(leftAt(1_000)), ITEM, 100)).toBe(0);
  });

  it('is unknown while nobody is signed in, and when the server refuses', async () => {
    const refused = signedIn(() => Promise.reject(new Error('down')));

    expect(await whereLeft(fakeClient(), ITEM, 100)).toBeNull();
    expect(await whereLeft(refused, ITEM, 100)).toBeNull();
  });

  it('is unknown once the wait is over', async () => {
    vi.useFakeTimers();
    const said = vi.fn();
    void whereLeft(
      signedIn(() => new Promise(() => undefined)),
      ITEM,
      100,
    ).then(said);

    await vi.advanceTimersByTimeAsync(99);
    expect(said).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);

    expect(said).toHaveBeenCalledExactlyOnceWith(null);
  });
});

const asks = (...minutes: number[]) => {
  const itemProgress = vi.fn<ItemProgress>();
  minutes.forEach((at) => itemProgress.mockImplementationOnce(leftAt(at * 60_000)));
  return { itemProgress, client: signedIn(itemProgress) };
};

describe('where they left it, asked as they press Play', () => {
  it('is what the player reads, once', async () => {
    const { client, itemProgress } = asks(1, 2);

    askWhereLeft(client, ITEM);

    expect(await whereLeft(client, ITEM, 100)).toBe(60);
    expect(itemProgress).toHaveBeenCalledOnce();
    expect(await whereLeft(client, ITEM, 100)).toBe(120);
  });

  it('is asked again for another title', async () => {
    const { client, itemProgress } = asks(1, 2);

    askWhereLeft(client, ITEM);

    expect(await whereLeft(client, movie('m2'), 100)).toBe(120);
    expect(itemProgress.mock.calls).toEqual([['m1'], ['m2']]);
  });

  it.each([
    [9_999, 60],
    [10_000, 120],
  ])('is asked again after ten seconds', async (elapsed, said) => {
    vi.useFakeTimers();
    const { client } = asks(1, 2);

    askWhereLeft(client, ITEM);
    vi.advanceTimersByTime(elapsed);

    expect(await whereLeft(client, ITEM, 100)).toBe(said);
  });

  it('is not asked while nobody is signed in', () => {
    const itemProgress = vi.fn<ItemProgress>();

    askWhereLeft(fakeClient({ playback: { itemProgress } }), ITEM);

    expect(itemProgress).not.toHaveBeenCalled();
  });
});
