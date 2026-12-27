import { afterEach, describe, expect, it, vi } from 'vitest';

const native = vi.hoisted((): { module: unknown } => ({ module: null }));

vi.mock('expo', () => ({ requireOptionalNativeModule: () => native.module }));

afterEach(() => {
  vi.resetModules();
});

describe('the Live Activities of this binary', () => {
  it('are nothing where the system has none', async () => {
    native.module = null;

    const { activities } = await import('./native-activities');

    expect(activities).toBeNull();
  });

  it('go through the native module of an iPhone', async () => {
    const end = vi.fn(() => Promise.resolve());
    native.module = { end };

    const { activities } = await import('./native-activities');
    await activities?.end('downloads');

    expect(end).toHaveBeenCalledWith('downloads', null);
  });
});
