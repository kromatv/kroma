import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

vi.mock(
  'expo-file-system/legacy',
  async () => (await import('./fake-disk.fixture')).fakeFileSystem,
);

const { jsonFile } = await import('./json-file');
const { disk } = await import('./fake-disk.fixture');

const FOLDER = 'file:///docs/kept/';
const Note = z.object({ text: z.string() });

afterEach(() => {
  disk.files.clear();
});

describe('a JSON file on the phone', () => {
  it('reads back what it wrote', async () => {
    const file = jsonFile(FOLDER, 'note', Note);

    await file.write({ text: 'hello' });

    expect(await file.read()).toEqual({ text: 'hello' });
  });

  it('leaves no draft behind once a write has landed', async () => {
    await jsonFile(FOLDER, 'note', Note).write({ text: 'hello' });

    expect([...disk.files.keys()]).toEqual([`${FOLDER}note.json`]);
  });

  it('answers null for a file that is not there', async () => {
    expect(await jsonFile(FOLDER, 'note', Note).read()).toBeNull();
  });

  it('answers null for a file of another shape', async () => {
    disk.files.set(`${FOLDER}note.json`, JSON.stringify({ words: 3 }));

    expect(await jsonFile(FOLDER, 'note', Note).read()).toBeNull();
  });

  it('answers null for a file cut short', async () => {
    disk.files.set(`${FOLDER}note.json`, '{"text":');

    expect(await jsonFile(FOLDER, 'note', Note).read()).toBeNull();
  });
});
