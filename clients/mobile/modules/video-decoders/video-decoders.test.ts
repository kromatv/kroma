import { beforeEach, describe, expect, it, vi } from 'vitest';

const env: { native: { decodesAv1?: unknown } | null } = vi.hoisted(() => ({ native: null }));

vi.mock('expo', () => ({
  requireOptionalNativeModule: () => env.native,
}));

async function load() {
  vi.resetModules();
  return import('./video-decoders.ts');
}

beforeEach(() => {
  env.native = null;
});

describe('whether the chip of this phone decodes AV1', () => {
  it('is no on a build without the native half', async () => {
    const { decodesAv1 } = await load();

    expect(decodesAv1()).toBe(false);
  });

  it.each([true, false])('is what the native half says: %s', async (answer) => {
    env.native = { decodesAv1: answer };

    const { decodesAv1 } = await load();

    expect(decodesAv1()).toBe(answer);
  });

  it('is no when the native half says something else', async () => {
    env.native = { decodesAv1: 'maybe' };

    const { decodesAv1 } = await load();

    expect(decodesAv1()).toBe(false);
  });
});
