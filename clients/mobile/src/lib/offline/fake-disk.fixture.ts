import { vi } from 'vitest';

/** The files an in-memory phone holds, by path. */
export const disk = { files: new Map<string, string>() };

function held(path: string): string {
  const body = disk.files.get(path);
  if (body === undefined) {
    throw new Error(`missing ${path}`);
  }
  return body;
}

function namesUnder(folder: string): string[] {
  const names = [...disk.files.keys()]
    .filter((path) => path.startsWith(folder))
    .map((path) => path.slice(folder.length).split('/')[0] ?? '');
  if (names.length === 0) {
    throw new Error(`missing ${folder}`);
  }
  return [...new Set(names)];
}

/** A stand-in for `expo-file-system/legacy` over `disk`. */
export const fakeFileSystem = {
  documentDirectory: 'file:///docs/',
  makeDirectoryAsync: vi.fn(async () => undefined),
  readAsStringAsync: vi.fn(async (path: string) => held(path)),
  writeAsStringAsync: vi.fn(async (path: string, body: string) => {
    disk.files.set(path, body);
  }),
  moveAsync: vi.fn(async ({ from, to }: { from: string; to: string }) => {
    disk.files.set(to, held(from));
    disk.files.delete(from);
  }),
  readDirectoryAsync: vi.fn(async (folder: string) => namesUnder(folder)),
  deleteAsync: vi.fn(async (path: string) => {
    for (const file of [...disk.files.keys()].filter((name) => name.startsWith(path))) {
      disk.files.delete(file);
    }
  }),
};
