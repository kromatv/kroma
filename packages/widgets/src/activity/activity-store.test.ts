import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ActivityPress } from './activity';
import { pictured } from './activity.fixture';
import { activityStore, type NativeActivities } from './activity-store';

function phone() {
  const hearers = new Set<(press: ActivityPress) => void>();
  const native = {
    show: vi.fn<NativeActivities['show']>(() => Promise.resolve()),
    end: vi.fn<NativeActivities['end']>(() => Promise.resolve()),
    settle: vi.fn<NativeActivities['settle']>(() => Promise.resolve()),
    addListener: (_event: 'onPress', hear: (press: ActivityPress) => void) => {
      hearers.add(hear);
      return { remove: () => hearers.delete(hear) };
    },
  };
  const press = (action: string, kind: ActivityPress['kind'] = 'downloads') =>
    hearers.forEach((hear) => hear({ id: `press-${action}`, kind, action }));
  return { native, press };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('a Live Activity', () => {
  it('is shown with its picture, then left to iOS while its clock is right', async () => {
    const { native } = phone();
    const store = activityStore(native);
    const { activity, picture } = pictured();

    await store.show({ activity, picture });
    vi.advanceTimersByTime(10_000);
    await store.show(pictured({ elapsed: 110 }));

    expect(native.show.mock.calls).toEqual([[activity, picture]]);
  });

  it('is brought up to date once its clock is wrong', async () => {
    const { native } = phone();
    const store = activityStore(native);

    await store.show(pictured());
    await store.show(pictured({ total: 900 }));

    expect(native.show).toHaveBeenCalledTimes(2);
  });

  it('is asked for again after iOS refused it', async () => {
    const { native } = phone();
    const store = activityStore(native);
    native.show.mockRejectedValueOnce(new Error('the app is not open'));

    await expect(store.show(pictured())).rejects.toThrow('the app is not open');
    await store.show(pictured());

    expect(native.show).toHaveBeenCalledTimes(2);
  });

  it('ends at once, or after its last words, and may come back as it was', async () => {
    const { native } = phone();
    const store = activityStore(native);
    const { activity } = pictured({ detail: 'Downloaded' });

    await store.show(pictured());
    await store.end('downloads');
    await store.show(pictured());
    await store.end('downloads', activity);

    expect(native.show).toHaveBeenCalledTimes(2);
    expect(native.end.mock.calls).toEqual([
      ['downloads', null],
      ['downloads', activity],
    ]);
  });
});

describe('a button of a Live Activity', () => {
  it('is answered, and the app is let go once that had time to show', () => {
    const { native, press } = phone();
    const answer = vi.fn();
    activityStore(native).onPress('downloads', answer);

    press('pause');
    const early = native.settle.mock.calls.length;
    vi.advanceTimersByTime(1_000);

    expect(answer).toHaveBeenCalledWith('pause');
    expect(early).toBe(0);
    expect(native.settle).toHaveBeenCalledWith('press-pause');
  });

  it('is heard for its own activity alone, and no more once nobody listens', () => {
    const { native, press } = phone();
    const answer = vi.fn();
    const leave = activityStore(native).onPress('downloads', answer);

    press('pause', 'remote');
    leave();
    press('pause');

    expect(answer).not.toHaveBeenCalled();
  });
});
