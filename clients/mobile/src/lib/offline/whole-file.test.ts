import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock(
  'expo-file-system/legacy',
  async () => (await import('./fake-disk.fixture')).fakeFileSystem,
);

const { readWhole, writeWhole } = await import('./whole-file');
const { disk, fakeFileSystem } = await import('./fake-disk.fixture');

const FOLDER = 'file:///docs/kept/';

afterEach(() => {
  disk.files.clear();
});

describe('a file written whole', () => {
  it('reads back what was written, and nothing before that', async () => {
    const before = await readWhole(FOLDER, 'note');

    await writeWhole(FOLDER, 'note', 'hello');

    expect(before).toBeNull();
    expect(await readWhole(FOLDER, 'note')).toBe('hello');
  });

  it('keeps the text it had when a write fails, and takes the next one', async () => {
    await writeWhole(FOLDER, 'note', 'first');
    fakeFileSystem.writeAsStringAsync.mockRejectedValueOnce(new Error('no space left'));

    await expect(writeWhole(FOLDER, 'note', 'second')).rejects.toThrow('no space left');
    const kept = await readWhole(FOLDER, 'note');
    await writeWhole(FOLDER, 'note', 'third');

    expect(kept).toBe('first');
    expect(await readWhole(FOLDER, 'note')).toBe('third');
  });

  it('reads the draft an iPhone had no time to put in place', async () => {
    disk.files.set(`${FOLDER}draft.note`, 'hello');

    expect(await readWhole(FOLDER, 'note')).toBe('hello');
  });

  it('holds the last of the writes asked at once', async () => {
    await Promise.all(['one', 'two', 'three'].map((text) => writeWhole(FOLDER, 'note', text)));

    expect([...disk.files]).toEqual([[`${FOLDER}note`, 'three']]);
  });

  it('waits for the write under way before it reads', async () => {
    await writeWhole(FOLDER, 'note', 'old');
    const writing = writeWhole(FOLDER, 'note', 'new');

    expect(await readWhole(FOLDER, 'note')).toBe('new');
    await writing;
  });

  it('says so when the file is there and cannot be read', async () => {
    await writeWhole(FOLDER, 'note', 'hello');
    fakeFileSystem.readAsStringAsync.mockRejectedValueOnce(new Error('the phone is locked'));

    await expect(readWhole(FOLDER, 'note')).rejects.toThrow('the phone is locked');
  });
});
