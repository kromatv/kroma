import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.doUnmock('expo');
});

async function setupWith(native: object | null) {
  vi.resetModules();
  vi.doMock('expo', () => ({ requireOptionalNativeModule: () => native }));
  return import('./app-intents-setup');
}

describe('keepPosters', () => {
  it('hands the posters to the native side', async () => {
    const native = { keepPosters: vi.fn(async () => undefined) };
    const { keepPosters } = await setupWith(native);

    await keepPosters({ a: 'https://kroma.test/a' });

    expect(native.keepPosters).toHaveBeenCalledWith({ a: 'https://kroma.test/a' });
  });

  it('keeps nothing where the app has no Spotlight', async () => {
    const { keepPosters } = await setupWith(null);

    await expect(keepPosters({ a: 'https://kroma.test/a' })).resolves.toBeUndefined();
  });
});

describe('showTitles', () => {
  it('asks the native side to put the catalog in Spotlight', async () => {
    const native = { showTitles: vi.fn(async () => undefined) };
    const { showTitles } = await setupWith(native);

    await showTitles();

    expect(native.showTitles).toHaveBeenCalledOnce();
  });

  it('shows nothing where the app has no Spotlight', async () => {
    const { showTitles } = await setupWith(null);

    await expect(showTitles()).resolves.toBeUndefined();
  });
});
