import { beforeEach, describe, expect, it, vi } from 'vitest';

const env: { native: { leaveOut: (uris: readonly string[]) => Promise<void> } | null } = vi.hoisted(
  () => ({ native: null }),
);

vi.mock('expo', () => ({
  requireOptionalNativeModule: () => env.native,
}));

async function load() {
  vi.resetModules();
  return import('./phone-backup.ts');
}

beforeEach(() => {
  env.native = null;
});

describe('files left out of the phone’s backup', () => {
  it('are named to the native half', async () => {
    const leaveOut = vi.fn(async () => undefined);
    env.native = { leaveOut };
    const { leaveOutOfBackup } = await load();

    await leaveOutOfBackup(['file:///docs/a.mp4']);

    expect(leaveOut).toHaveBeenCalledExactlyOnceWith(['file:///docs/a.mp4']);
  });

  it('stop nothing when the phone refuses', async () => {
    env.native = { leaveOut: () => Promise.reject(new Error('refused')) };
    const { leaveOutOfBackup } = await load();

    await expect(leaveOutOfBackup(['file:///docs/a.mp4'])).resolves.toBeUndefined();
  });

  it('are nobody’s business on a build without the native half', async () => {
    const { leaveOutOfBackup } = await load();

    await expect(leaveOutOfBackup(['file:///docs/a.mp4'])).resolves.toBeUndefined();
  });
});
