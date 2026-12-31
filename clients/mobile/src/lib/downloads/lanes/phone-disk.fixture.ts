import { vi } from 'vitest';

/** The files of the phone by uri. */
export const disk = {
  files: new Map<string, Uint8Array>(),
  free: Number.POSITIVE_INFINITY,
};

const text = new TextDecoder();
const heldAt = (uri: string) => disk.files.get(uri) ?? new Uint8Array();

function appendTo(uri: string, bytes: Uint8Array): void {
  const before = heldAt(uri);
  const after = new Uint8Array(before.length + bytes.length);
  after.set(before);
  after.set(bytes, before.length);
  disk.files.set(uri, after);
}

class Handle {
  offset = 0;
  private readonly uri: string;

  constructor(uri: string) {
    this.uri = uri;
  }

  get size() {
    return heldAt(this.uri).length;
  }

  readBytes(length: number) {
    const bytes = heldAt(this.uri).slice(this.offset, this.offset + length);
    this.offset += bytes.length;
    return Promise.resolve(bytes);
  }

  writeBytes(bytes: Uint8Array) {
    appendTo(this.uri, bytes);
    return Promise.resolve();
  }

  close() {
    this.offset = 0;
  }
}

class File {
  private readonly uri: string;

  constructor(uri: string) {
    this.uri = uri;
  }

  create() {
    disk.files.set(this.uri, new Uint8Array());
  }

  open() {
    if (!disk.files.has(this.uri)) {
      throw new Error(`no file at ${this.uri}`);
    }
    return new Handle(this.uri);
  }
}

vi.doMock('expo-file-system', () => ({ File, FileMode: { ReadOnly: 'r', WriteOnly: 'w' } }));

const later =
  <Asked extends unknown[], Answer>(answer: (...asked: Asked) => Answer) =>
  (...asked: Asked) =>
    Promise.resolve(answer(...asked));

vi.doMock('expo-file-system/legacy', () => ({
  documentDirectory: 'file:///docs/',
  getFreeDiskStorageAsync: later(() => disk.free),
  makeDirectoryAsync: later(() => undefined),
  getInfoAsync: later((uri: string) => ({
    exists: disk.files.has(uri),
    size: heldAt(uri).length,
  })),
  readAsStringAsync: later((uri: string) => text.decode(heldAt(uri))),
  writeAsStringAsync: later((uri: string, written: string) => {
    disk.files.set(uri, new TextEncoder().encode(written));
  }),
  moveAsync: later(({ from, to }: { from: string; to: string }) => {
    disk.files.set(to, heldAt(from));
    disk.files.delete(from);
  }),
  deleteAsync: later((uri: string) => {
    disk.files.delete(uri);
  }),
  readDirectoryAsync: later((folder: string) =>
    [...disk.files.keys()]
      .filter((uri) => uri.startsWith(folder))
      .map((uri) => uri.slice(folder.length)),
  ),
}));

/** Bytes that tell their place, so a block out of its turn shows. */
export const filmOf = (length: number) => Uint8Array.from({ length }, (_, at) => (at * 7) % 251);

interface Cutting {
  lanes: number;
  stripe: number;
}

/** What lane `lane` carries of `film`. */
export const laneOf = (film: Uint8Array, { lanes, stripe }: Cutting, lane: number): Uint8Array =>
  film.filter((_, at) => Math.floor(at / stripe) % lanes === lane);
