import type { KromaClient } from '@kromatv/client';
import { fakeClient } from '@kromatv/client/test';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { pendingAnswer } from '#tv/shared/pending-answer.fixture';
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

const late = (itemProgress: ItemProgress) => {
  const { answer, land } = pendingAnswer<Awaited<ReturnType<ItemProgress>>>();
  const asked = vi.fn(itemProgress).mockReturnValueOnce(answer);
  const client = signedIn(asked);
  const press = async () => {
    const said = askWhereLeft(client, ITEM, 100);
    await vi.advanceTimersByTimeAsync(100);
    land(await leftAt(60_000)());
    return said;
  };
  return { asked, client, press };
};

describe('where they left it, asked as they press Play', () => {
  beforeEach(() => void vi.useFakeTimers());

  it('is what the server says, asked for once', async () => {
    const asked = vi.fn(leftAt(90_000));

    expect(await askWhereLeft(signedIn(asked), ITEM, 100)).toBe(90);
    expect(asked).toHaveBeenCalledOnce();
  });

  it('is asked again by the player of a later press', async () => {
    const asked = vi.fn(leftAt(120_000)).mockImplementationOnce(leftAt(60_000));
    const client = signedIn(asked);

    await askWhereLeft(client, ITEM, 100);

    expect(await whereLeft(client, ITEM, 100)).toBe(120);
  });

  it('is read by the player that opens when the server is slow, once', async () => {
    const { asked, client, press } = late(leftAt(120_000));

    expect(await press()).toBeNull();

    expect(await whereLeft(client, ITEM, 100)).toBe(60);
    expect(asked).toHaveBeenCalledOnce();
    expect(await whereLeft(client, ITEM, 100)).toBe(120);
  });

  it('is not read for another title', async () => {
    const { asked, client, press } = late(leftAt(120_000));
    await press();

    expect(await whereLeft(client, movie('m2'), 100)).toBe(120);
    expect(asked.mock.calls).toEqual([['m1'], ['m2']]);
  });

  it.each([
    [9_999, 60],
    [10_000, 120],
  ])('is asked again after ten seconds', async (elapsed, said) => {
    const { client, press } = late(leftAt(120_000));
    await press();
    vi.advanceTimersByTime(elapsed);

    expect(await whereLeft(client, ITEM, 100)).toBe(said);
  });

  it('is not asked while nobody is signed in', async () => {
    const itemProgress = vi.fn<ItemProgress>();

    expect(await askWhereLeft(fakeClient({ playback: { itemProgress } }), ITEM, 100)).toBeNull();
    expect(itemProgress).not.toHaveBeenCalled();
  });
});
