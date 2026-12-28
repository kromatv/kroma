import { afterEach, expect, it, vi } from 'vitest';

const folders = vi.hoisted(() => ({
  listedFolder: 'file:///phone/Documents/',
  privateFolder: vi.fn((name: string) => `file:///phone/Library/${name}/`),
}));

vi.mock('#mobile/lib/phone-folders', () => folders);

afterEach(() => {
  vi.resetModules();
});

it('brings in what a transfer of an earlier build has just written', async () => {
  const { gatherDownloads } = await import('./paths');
  folders.privateFolder.mockClear();

  gatherDownloads();

  expect(folders.privateFolder).toHaveBeenCalledExactlyOnceWith('kroma-downloads');
});

it('moves nothing away from a launch that goes on with the old folder', async () => {
  folders.privateFolder.mockReturnValueOnce('file:///phone/Documents/kroma-downloads/');
  const { DIR, gatherDownloads } = await import('./paths');
  folders.privateFolder.mockClear();

  gatherDownloads();

  expect(DIR).toBe('file:///phone/Documents/kroma-downloads/');
  expect(folders.privateFolder).not.toHaveBeenCalled();
});
