import { downloadAsync, FileSystemSessionType } from 'expo-file-system/legacy';
import { expect, it, vi } from 'vitest';

vi.mock('expo-file-system/legacy', () => ({
  downloadAsync: vi.fn(async () => ({})),
  FileSystemSessionType: { BACKGROUND: 0, FOREGROUND: 1 },
}));

import { takeSmallFile } from './small-file';

const URL = 'https://kroma.test/sub/itm_1/0';
const PATH = 'file:///data/itm_1.e0.vtt';

const asked = () => vi.mocked(downloadAsync).mock.calls.map(([, , options]) => options);

it('asks for the file from the app itself, and once', async () => {
  vi.mocked(downloadAsync).mockClear();

  await takeSmallFile(URL, PATH);

  expect(asked()).toEqual([{ sessionType: FileSystemSessionType.FOREGROUND }]);
});

it('hands the file to the system when the app could not fetch it', async () => {
  vi.mocked(downloadAsync).mockClear().mockRejectedValueOnce(new Error('connection lost'));

  await takeSmallFile(URL, PATH);

  expect(asked()).toEqual([
    { sessionType: FileSystemSessionType.FOREGROUND },
    { sessionType: FileSystemSessionType.BACKGROUND },
  ]);
  expect(downloadAsync).toHaveBeenLastCalledWith(URL, PATH, expect.anything());
});

it('fails when neither could', async () => {
  vi.mocked(downloadAsync)
    .mockRejectedValueOnce(new Error('connection lost'))
    .mockRejectedValueOnce(new Error('no answer'));

  await expect(takeSmallFile(URL, PATH)).rejects.toThrow('no answer');
});
