import { beforeEach, describe, expect, it, vi } from 'vitest';

const half = vi.hoisted((): { current: { aim: (target: string | null) => void } | null } => ({
  current: null,
}));
vi.mock('expo', () => ({ requireOptionalNativeModule: () => half.current }));

const SALON = {
  device: 'Salon',
  playingOn: 'Playing on Salon',
  googleCast: { host: '192.0.2.7', item: 'i1' },
};

beforeEach(() => vi.resetModules());

describe('the TV the Lock Screen drives', () => {
  it('is kept for the native half, then forgotten', async () => {
    const aim = vi.fn();
    half.current = { aim };
    const { aimRemote } = await import('./tv-remote.ts');

    await aimRemote(SALON);
    await aimRemote(null);

    expect(aim.mock.calls).toEqual([[JSON.stringify(SALON)], [null]]);
  });

  it('is nothing on a build without that half', async () => {
    half.current = null;
    const { aimRemote } = await import('./tv-remote.ts');

    await expect(aimRemote(SALON)).resolves.toBeUndefined();
  });
});
