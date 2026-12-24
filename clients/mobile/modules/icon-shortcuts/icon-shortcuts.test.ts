import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { IconShortcut } from './icon-shortcuts.ts';

function nativeHalf(launchedBy: unknown = null) {
  const listeners = new Set<() => void>();
  let pressed = launchedBy;
  return {
    set: vi.fn(async () => undefined),
    takePressed: () => {
      const taken = pressed;
      pressed = null;
      return taken;
    },
    addListener: (_event: string, listener: () => void) => {
      listeners.add(listener);
      return { remove: () => listeners.delete(listener) };
    },
    press: (target: string) => {
      pressed = target;
      for (const listener of listeners) {
        listener();
      }
    },
  };
}

const env: { native: ReturnType<typeof nativeHalf> | null } = vi.hoisted(() => ({ native: null }));

vi.mock('expo', () => ({ requireOptionalNativeModule: () => env.native }));

async function load(native: ReturnType<typeof nativeHalf> | null) {
  env.native = native;
  vi.resetModules();
  return import('./icon-shortcuts.ts');
}

const search: IconShortcut = {
  id: 'search',
  title: 'Search',
  subtitle: null,
  icon: 'search',
  target: 'search',
};

beforeEach(() => {
  env.native = null;
});

describe('setting the shortcuts', () => {
  it('hands the system the lines in their order', async () => {
    const native = nativeHalf();
    const { setIconShortcuts } = await load(native);

    await setIconShortcuts([search]);

    expect(native.set).toHaveBeenCalledExactlyOnceWith([search]);
  });

  it('does nothing on a build without the native half', async () => {
    const { setIconShortcuts } = await load(null);

    await expect(setIconShortcuts([search])).resolves.toBeUndefined();
  });
});

describe('answering the shortcuts', () => {
  it('answers the one that launched the app, once', async () => {
    const { answerIconShortcuts } = await load(nativeHalf('search'));
    const answer = vi.fn();

    answerIconShortcuts(answer);
    answerIconShortcuts(answer);

    expect(answer).toHaveBeenCalledExactlyOnceWith('search');
  });

  it('answers each one pressed while the app runs, until it stops', async () => {
    const native = nativeHalf();
    const { answerIconShortcuts } = await load(native);
    const answer = vi.fn();

    const stop = answerIconShortcuts(answer);
    native.press('downloads');
    stop();
    native.press('search');

    expect(answer.mock.calls).toEqual([['downloads']]);
  });

  it('answers nothing when the app was opened from its icon', async () => {
    const { answerIconShortcuts } = await load(nativeHalf());
    const answer = vi.fn();

    answerIconShortcuts(answer);

    expect(answer).not.toHaveBeenCalled();
  });

  it('answers nothing on a build without the native half', async () => {
    const { answerIconShortcuts } = await load(null);
    const answer = vi.fn();

    answerIconShortcuts(answer)();

    expect(answer).not.toHaveBeenCalled();
  });
});
