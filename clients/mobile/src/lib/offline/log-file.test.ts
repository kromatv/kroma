import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock(
  'expo-file-system/legacy',
  async () => (await import('./fake-disk.fixture')).fakeFileSystem,
);

const { logFile } = await import('./log-file');
const { disk } = await import('./fake-disk.fixture');

const FOLDER = 'file:///docs/kept/';

afterEach(() => {
  disk.files.clear();
});

describe('a text file that grows', () => {
  it('answers null before anything is written', async () => {
    expect(await logFile(FOLDER, 'reads').read()).toBeNull();
  });

  it('adds to its end', async () => {
    const file = logFile(FOLDER, 'reads');

    await file.append('a');
    await file.append('b');

    expect(await file.read()).toBe('ab');
  });

  it('is replaced whole, and leaves no draft', async () => {
    const file = logFile(FOLDER, 'reads');
    await file.append('a');

    await file.replace('c');

    expect(await file.read()).toBe('c');
    expect([...disk.files.keys()]).toEqual([`${FOLDER}reads.log`]);
  });
});
