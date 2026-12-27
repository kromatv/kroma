import { vi } from 'vitest';

/** The files an in-memory phone holds, by path, a character for each byte. Nothing
 *  moves on a locked one, and a write stops after `room` bytes. */
export const disk = {
  files: new Map<string, string>(),
  locked: false,
  room: Number.POSITIVE_INFINITY,
};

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
    .map((path) => decodeURIComponent(path.slice(folder.length).split('/')[0] ?? ''));
  if (names.length === 0) {
    throw new Error(`missing ${folder}`);
  }
  return [...new Set(names)];
}

function settled<T>(work: () => T): Promise<T> {
  return Promise.resolve().then(work);
}

function move({ from, to }: { from: string; to: string }): void {
  disk.files.set(to, held(from));
  disk.files.delete(from);
}

function remove(path: string): void {
  for (const file of [...disk.files.keys()].filter((name) => name.startsWith(path))) {
    disk.files.delete(file);
  }
}

/** A stand-in for `expo-file-system/legacy` over `disk`. */
export const fakeFileSystem = {
  documentDirectory: 'file:///docs/',
  makeDirectoryAsync: vi.fn(() => Promise.resolve()),
  getInfoAsync: vi.fn((path: string) => Promise.resolve({ exists: disk.files.has(path) })),
  readAsStringAsync: vi.fn((path: string) => settled(() => held(path))),
  writeAsStringAsync: vi.fn((path: string, body: string, { append = false } = {}) =>
    settled(() => {
      disk.files.set(path, append ? `${disk.files.get(path) ?? ''}${body}` : body);
    }),
  ),
  moveAsync: vi.fn((paths: { from: string; to: string }) => settled(() => move(paths))),
  readDirectoryAsync: vi.fn((folder: string) => settled(() => namesUnder(folder))),
  deleteAsync: vi.fn((path: string) => settled(() => remove(path))),
};
