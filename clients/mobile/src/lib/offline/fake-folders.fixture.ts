import { disk } from './fake-disk.fixture';

const uriOf = (part: string | FakeDirectory) => (typeof part === 'string' ? part : part.uri);

const lastPart = (uri: string) => uri.replace(/\/$/, '').split('/').pop() ?? '';

const under = (folder: string) => [...disk.files.keys()].filter((path) => path.startsWith(folder));

function refuseWhileLocked(): void {
  if (disk.locked) {
    throw new Error('the phone is locked');
  }
}

function carry(from: string, to: string): void {
  refuseWhileLocked();
  disk.files.set(to, disk.files.get(from) ?? '');
  disk.files.delete(from);
}

class FakeDirectory {
  readonly uri: string;

  constructor(...parts: (string | FakeDirectory)[]) {
    const path = parts.map(uriOf).join('/');
    this.uri = `${path.replaceAll(/([^:/])\/{2,}/g, '$1/').replace(/\/$/, '')}/`;
  }

  get name() {
    return lastPart(this.uri);
  }

  get exists() {
    return under(this.uri).length > 0;
  }

  create() {
    refuseWhileLocked();
  }

  list(): (FakeDirectory | FakeFile)[] {
    const names = new Set(under(this.uri).map((path) => path.slice(this.uri.length)));
    const folders = [...names].flatMap((name) => /^([^/]+)\//.exec(name)?.[1] ?? []);
    return [
      ...[...names].filter((name) => !name.includes('/')).map((name) => new FakeFile(this, name)),
      ...[...new Set(folders)].map((name) => new FakeDirectory(this, name)),
    ];
  }

  moveSync(to: FakeDirectory) {
    const target = to.exists ? `${to.uri}${this.name}/` : to.uri;
    for (const path of under(this.uri)) {
      carry(path, `${target}${path.slice(this.uri.length)}`);
    }
  }

  delete() {
    for (const path of under(this.uri)) {
      disk.files.delete(path);
    }
  }
}

const asBytes = (text: string) => Uint8Array.from(text, (char) => char.codePointAt(0) ?? 0);

const asText = (bytes: Uint8Array) => Array.from(bytes, (b) => String.fromCodePoint(b)).join('');

class FakeHandle {
  offset = 0;
  private open = true;

  constructor(private readonly uri: string) {}

  private get text() {
    if (!this.open) {
      throw new Error(`closed ${this.uri}`);
    }
    return disk.files.get(this.uri) ?? '';
  }

  get size() {
    return this.text.length;
  }

  readBytes(length: number) {
    const read = this.text.slice(this.offset, this.offset + length);
    this.offset += read.length;
    return Promise.resolve(asBytes(read));
  }

  writeBytes(bytes: Uint8Array) {
    const written = asText(bytes).slice(0, disk.room);
    disk.files.set(
      this.uri,
      this.text.slice(0, this.offset) + written + this.text.slice(this.offset + written.length),
    );
    this.offset += written.length;
    return written.length < bytes.length ? Promise.reject(new Error('stopped')) : Promise.resolve();
  }

  close() {
    this.open = false;
  }
}

class FakeFile {
  readonly uri: string;

  constructor(first: string | FakeDirectory, name = '') {
    this.uri = `${uriOf(first)}${name}`;
  }

  get name() {
    return lastPart(this.uri);
  }

  get exists() {
    return disk.files.has(this.uri);
  }

  moveSync(to: FakeDirectory | FakeFile) {
    const target = to instanceof FakeDirectory ? `${to.uri}${this.name}` : to.uri;
    if (!disk.files.has(this.uri) || disk.files.has(target)) {
      throw new Error(`cannot move ${this.uri} to ${target}`);
    }
    carry(this.uri, target);
  }

  move(to: FakeDirectory | FakeFile): Promise<void> {
    return Promise.resolve().then(() => this.moveSync(to));
  }

  open() {
    if (!this.exists) {
      throw new Error(`missing ${this.uri}`);
    }
    return new FakeHandle(this.uri);
  }

  bytes() {
    const text = disk.files.get(this.uri);
    return text === undefined
      ? Promise.reject(new Error(`missing ${this.uri}`))
      : Promise.resolve(asBytes(text));
  }
}

/** A stand-in for `expo-file-system` over the files of `disk`. */
export const fakeFolders = {
  Directory: FakeDirectory,
  File: FakeFile,
  FileMode: { ReadOnly: 'r', ReadWrite: 'rw' },
  Paths: {
    join: (folder: FakeDirectory, name: string) => `${folder.uri}${name}`,
    info: (uri: string) => ({ exists: disk.files.has(uri) || under(`${uri}/`).length > 0 }),
  },
};
