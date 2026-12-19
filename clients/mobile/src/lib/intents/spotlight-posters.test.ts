import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.doUnmock('expo');
});

async function postersWith(native: { keepPosters: (posters: object) => Promise<unknown> } | null) {
  vi.resetModules();
  vi.doMock('expo', () => ({ requireOptionalNativeModule: () => native }));
  const { keepPosters } = await import('./spotlight-posters');
  return keepPosters;
}

describe('keepPosters', () => {
  it('hands the posters to the native side and resolves how many it added', async () => {
    const native = { keepPosters: vi.fn(async () => 2) };
    const keepPosters = await postersWith(native);

    await expect(keepPosters({ a: 'https://kroma.test/a' })).resolves.toBe(2);
    expect(native.keepPosters).toHaveBeenCalledWith({ a: 'https://kroma.test/a' });
  });

  it('counts nothing added for an answer that is not a count', async () => {
    const keepPosters = await postersWith({ keepPosters: async () => 'done' });

    await expect(keepPosters({})).resolves.toBe(0);
  });

  it('adds nothing where the app has no Spotlight', async () => {
    const keepPosters = await postersWith(null);

    await expect(keepPosters({ a: 'https://kroma.test/a' })).resolves.toBe(0);
  });
});
