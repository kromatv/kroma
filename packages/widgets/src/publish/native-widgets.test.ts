import { afterEach, describe, expect, it, vi } from 'vitest';

const native = vi.hoisted((): { module: unknown } => ({ module: null }));

vi.mock('expo', () => ({ requireOptionalNativeModule: () => native.module }));

afterEach(() => {
  vi.resetModules();
});

describe('the widgets of this binary', () => {
  it('are nothing in one built without them', async () => {
    native.module = null;

    const { widgets } = await import('./native-widgets');

    expect(widgets).toBeNull();
  });

  it('are published through the native module in one that has it', async () => {
    const clear = vi.fn(() => Promise.resolve());
    native.module = { publish: vi.fn(() => Promise.resolve()), clear };

    const { widgets } = await import('./native-widgets');
    await widgets?.clear();

    expect(clear).toHaveBeenCalled();
  });
});
