import { beforeEach, describe, expect, it, vi } from 'vitest';

const native = vi.hoisted(() => {
  const info: { exists: boolean; size?: number } = { exists: true, size: 42_000 };
  const copied: { from: string; to: string }[] = [];
  return {
    network: Promise.resolve({ type: 'WIFI' }),
    info,
    copied,
    remove: vi.fn(() => Promise.resolve()),
    prefetch: vi.fn(() => Promise.resolve(true)),
    clearDisk: vi.fn(() => Promise.resolve(true)),
    clearMemory: vi.fn(() => Promise.reject(new Error('busy'))),
  };
});

vi.mock(
  '#mobile/lib/phone-folders',
  async () => (await import('#mobile/lib/phone-folders.fixture')).plainFolders,
);
vi.mock('expo-file-system/legacy', () => ({
  makeDirectoryAsync: () => Promise.resolve(),
  copyAsync: (paths: { from: string; to: string }) => {
    native.copied.push(paths);
    return Promise.resolve();
  },
  getInfoAsync: () => Promise.resolve(native.info),
  deleteAsync: native.remove,
  readDirectoryAsync: () => Promise.reject(new Error('missing')),
  readAsStringAsync: () => Promise.reject(new Error('missing')),
}));
vi.mock('expo-image', () => ({
  Image: {
    getCachePathAsync: () => Promise.resolve('/caches/sd/abc'),
    prefetch: native.prefetch,
    clearDiskCache: native.clearDisk,
    clearMemoryCache: native.clearMemory,
  },
}));
vi.mock('expo-network', () => ({
  NetworkStateType: { WIFI: 'WIFI', ETHERNET: 'ETHERNET', CELLULAR: 'CELLULAR' },
  getNetworkStateAsync: () => native.network,
}));
vi.mock('react-native', () => ({ Dimensions: { get: () => ({ width: 390, height: 844 }) } }));

const { artVault, clearPhoneArt, phoneArt, phoneArtDisk } = await import('./phone-art');

beforeEach(() => {
  native.network = Promise.resolve({ type: 'WIFI' });
  native.copied.length = 0;
});

describe('phoneArtDisk', () => {
  it('copies the image cache file into the vault folder and answers its bytes', async () => {
    const disk = phoneArtDisk();

    const bytes = await disk.copy('/caches/sd/abc', `${disk.folder}dune`);

    expect(bytes).toBe(42_000);
    expect(native.copied).toEqual([
      { from: 'file:///caches/sd/abc', to: 'file:///docs/kroma-art/dune' },
    ]);
  });

  it('counts no bytes for a copy that left no file', async () => {
    native.info = { exists: false };
    const disk = phoneArtDisk();

    await expect(disk.copy('file:///caches/a', `${disk.folder}a`)).resolves.toBe(0);
    expect(native.copied[0]?.from).toBe('file:///caches/a');
  });

  it('deletes a picture that may already be gone', async () => {
    await phoneArtDisk().remove('file:///docs/kroma-art/dune');

    expect(native.remove).toHaveBeenCalledWith('file:///docs/kroma-art/dune', { idempotent: true });
  });

  it('lists nothing before the folder exists', async () => {
    await expect(phoneArtDisk().list()).resolves.toEqual([]);
  });

  it('finds a picture in the image cache by its address', async () => {
    await expect(phoneArtDisk().cachedFile('https://kroma.test/a')).resolves.toBe('/caches/sd/abc');
  });
});

describe('phoneArt', () => {
  it('counts Wi-Fi and a cable as room for posters, and mobile data or an unread radio as none', async () => {
    const wifi = await phoneArt.onWifi();
    native.network = Promise.resolve({ type: 'CELLULAR' });
    const cellular = await phoneArt.onWifi();
    native.network = Promise.reject(new Error('no radio'));
    const unknown = await phoneArt.onWifi();

    expect([wifi, cellular, unknown]).toEqual([true, false, false]);
  });

  it('prefetches into the disk cache, for the window width', async () => {
    await phoneArt.prefetch(['https://kroma.test/a']);

    expect(native.prefetch).toHaveBeenCalledWith(['https://kroma.test/a'], 'disk');
    expect(phoneArt.pageWidth()).toBe(390);
  });
});

describe('clearPhoneArt', () => {
  it('empties the vault and both image caches, whichever of them fails', async () => {
    const clear = vi.spyOn(artVault, 'clear').mockResolvedValue();

    await clearPhoneArt();

    expect(clear).toHaveBeenCalledTimes(1);
    expect(native.clearDisk).toHaveBeenCalledTimes(1);
    expect(native.clearMemory).toHaveBeenCalledTimes(1);
  });
});
