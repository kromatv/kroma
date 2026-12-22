import { randomFillSync } from 'node:crypto';
import { fromB64url, openKept } from '@kromatv/seal';
import vectors from '@kromatv/seal/vectors.json';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const REGISTRATION = { server: 'http://kroma.test', endpoint: 'v1.grant' };

const env = vi.hoisted((): { native: unknown } => ({ native: null }));

vi.mock('expo', () => ({
  requireOptionalNativeModule: () => env.native,
}));

function phone() {
  let kept: string | null = null;
  return {
    fillRandom: vi.fn((bytes: Uint8Array) => {
      randomFillSync(bytes);
    }),
    read: vi.fn(async () => kept),
    write: vi.fn(async (text: string) => {
      kept = text;
    }),
  };
}

async function load() {
  vi.resetModules();
  const { pushSealing } = await import('./push-seal.ts');
  if (!pushSealing) {
    throw new Error('this build seals nothing');
  }
  return pushSealing;
}

beforeEach(() => {
  env.native = phone();
  vi.stubGlobal('crypto', undefined);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('sealing what this phone is pushed', () => {
  it('is absent on a build without the native half', async () => {
    env.native = null;
    vi.resetModules();

    const { pushSealing } = await import('./push-seal.ts');

    expect(pushSealing).toBeUndefined();
  });

  it('keeps the key where the native code that opens a push reads it', async () => {
    const native = phone();
    native.fillRandom.mockImplementationOnce((bytes) => bytes.set(fromB64url(vectors.seed)));
    env.native = native;
    const sealing = await load();

    const offer = await sealing.offer();
    await offer.accept(vectors.ciphertext, REGISTRATION);

    expect(offer.sealOffer).toBe(vectors.publicKey);
    expect(await sealing.covers(REGISTRATION)).toBe(true);
    vi.unstubAllGlobals();
    expect(await openKept(await native.read(), vectors.sealed)).toContain(vectors.json);
  });

  it('leaves the random source a platform has alone', async () => {
    const native = phone();
    env.native = native;
    vi.unstubAllGlobals();
    const sealing = await load();

    await sealing.offer();

    expect(native.fillRandom).not.toHaveBeenCalled();
  });
});
