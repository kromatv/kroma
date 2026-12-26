// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';

interface Written {
  name: string;
  content: string;
  encoding: string;
}

const library = vi.hoisted(() => ({ launchImageLibraryAsync: vi.fn() }));
const system = vi.hoisted(() => {
  const written: Written[] = [];
  return { pickFileAsync: vi.fn(), pickDirectoryAsync: vi.fn(), written };
});

vi.mock('expo-image-picker', () => library);
vi.mock('expo-file-system', () => {
  class File {
    static readonly pickFileAsync = system.pickFileAsync;
    constructor(
      readonly parent: unknown,
      readonly name: string,
    ) {}
    write(content: string, options: { encoding: string }) {
      system.written.push({ name: this.name, content, encoding: options.encoding });
      return Promise.resolve();
    }
  }
  return { File, Directory: { pickDirectoryAsync: system.pickDirectoryAsync } };
});

import { File } from 'expo-file-system';
import { pickFile, pickImage, saveFile } from '#mobile/lib/device-files';

const PHOTO = new Blob(['jpeg'], { type: 'image/jpeg' });
const ARCHIVE = new Blob(['KROMA'], { type: 'application/zip' });

function reading(data: Blob) {
  const read = vi.fn(() => Promise.resolve({ blob: () => Promise.resolve(data) }));
  vi.stubGlobal('fetch', read);
  return read;
}

function folder(create: (name: string) => File = (name) => new File('/picked', name)) {
  const chosen = { createFile: vi.fn(create) };
  system.pickDirectoryAsync.mockResolvedValue(chosen);
  return chosen;
}

afterEach(() => {
  system.written.length = 0;
});

describe('an image from the photo library', () => {
  it('is the bytes of the photo chosen', async () => {
    library.launchImageLibraryAsync.mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file:///photos/one.jpg' }],
    });
    const read = reading(PHOTO);

    await expect(pickImage()).resolves.toBe(PHOTO);
    expect(read).toHaveBeenCalledWith('file:///photos/one.jpg');
  });

  it('is nothing when the library is closed', async () => {
    library.launchImageLibraryAsync.mockResolvedValue({ canceled: true, assets: null });

    await expect(pickImage()).resolves.toBeNull();
  });

  it('is nothing when the library gives no photo back', async () => {
    library.launchImageLibraryAsync.mockResolvedValue({ canceled: false, assets: [] });

    await expect(pickImage()).resolves.toBeNull();
  });

  it('asks for photos only, with the options a caller adds on top', async () => {
    library.launchImageLibraryAsync.mockResolvedValue({ canceled: true, assets: null });

    await pickImage({ allowsEditing: true, aspect: [1, 1] });

    expect(library.launchImageLibraryAsync).toHaveBeenCalledWith({
      mediaTypes: ['images'],
      quality: 0.9,
      allowsEditing: true,
      aspect: [1, 1],
    });
  });
});

describe('a file from the document picker', () => {
  it('is the name and the bytes of the file chosen, offered by its types', async () => {
    system.pickFileAsync.mockResolvedValue({
      canceled: false,
      result: { name: 'kroma-backup.kroma', uri: 'file:///inbox/kroma-backup.kroma' },
    });
    const read = reading(ARCHIVE);

    const picked = await pickFile([
      '.zip',
      '.kroma',
      'application/zip',
      'application/octet-stream',
    ]);

    expect(picked).toEqual({ name: 'kroma-backup.kroma', data: ARCHIVE });
    expect(read).toHaveBeenCalledWith('file:///inbox/kroma-backup.kroma');
    expect(system.pickFileAsync).toHaveBeenCalledWith({
      mimeTypes: ['application/zip', 'application/octet-stream'],
    });
  });

  it('is nothing when the picker is closed', async () => {
    system.pickFileAsync.mockResolvedValue({ canceled: true, result: null });

    await expect(pickFile(['.zip'])).resolves.toBeNull();
  });
});

describe('a file kept on the device', () => {
  it('is written into the folder chosen, with its type', async () => {
    const chosen = folder();

    await expect(saveFile(ARCHIVE, 'kroma-backup.kroma')).resolves.toBe(true);

    expect(chosen.createFile).toHaveBeenCalledWith('kroma-backup.kroma', 'application/zip');
    expect(system.written).toEqual([
      { name: 'kroma-backup.kroma', content: btoa('KROMA'), encoding: 'base64' },
    ]);
  });

  it('is written as plain bytes when it has no type', async () => {
    const chosen = folder();

    await saveFile(new Blob(['KROMA']), 'kroma-backup.kroma');

    expect(chosen.createFile).toHaveBeenCalledWith(
      'kroma-backup.kroma',
      'application/octet-stream',
    );
  });

  it('is written over a file of the same name already in the folder', async () => {
    folder(() => {
      throw new Error('already exists');
    });

    await saveFile(ARCHIVE, 'kroma-backup.kroma');

    expect(system.written).toEqual([
      { name: 'kroma-backup.kroma', content: btoa('KROMA'), encoding: 'base64' },
    ]);
  });

  it('says so when what to keep cannot be read', async () => {
    folder();
    vi.spyOn(FileReader.prototype, 'readAsDataURL').mockImplementation(function (this: FileReader) {
      this.dispatchEvent(new Event('error'));
    });

    await expect(saveFile(ARCHIVE, 'kroma-backup.kroma')).rejects.toThrow('unreadable');
    expect(system.written).toEqual([]);
  });

  it('is not kept when no folder is chosen', async () => {
    system.pickDirectoryAsync.mockRejectedValue(new Error('cancelled'));

    await expect(saveFile(ARCHIVE, 'kroma-backup.kroma')).resolves.toBe(false);
    expect(system.written).toEqual([]);
  });
});
