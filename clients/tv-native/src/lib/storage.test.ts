import { beforeEach, describe, expect, it, vi } from 'vitest';

interface FakeFile {
  exists: boolean;
  contents: string | null;
  write(data: string): void;
  text(): Promise<string>;
}

const fs = vi.hoisted(() => ({
  lying: new Set<string>(),
  refusing: new Set<string>(),
  failing: new Set<string>(),
  unreadable: new Set<string>(),
  files: new Map<string, FakeFile>(),
  created: [] as string[],
  writes: [] as Array<{ dir: string; data: string }>,
}));

vi.mock('expo-file-system', () => {
  class Directory {
    readonly path: string;
    constructor(base: { path: string } | string, name?: string) {
      const root = typeof base === 'string' ? base : base.path;
      this.path = name ? `${root}/${name}` : root;
      if (fs.refusing.has(root)) {
        throw new Error(`no access to ${root}`);
      }
    }
    get exists() {
      return fs.created.includes(this.path);
    }
    create() {
      fs.created.push(this.path);
    }
  }

  class File {
    readonly dir: string;
    readonly key: string;
    constructor(directory: { path: string } | string, ...names: string[]) {
      this.dir = typeof directory === 'string' ? directory : directory.path;
      this.key = [this.dir, ...names].join('/');
    }
    get exists() {
      return fs.files.has(this.key);
    }
    delete() {
      fs.files.delete(this.key);
    }
    async write(data: string) {
      await Promise.resolve();
      this.writeSync(data);
    }
    writeSync(data: string) {
      if (fs.failing.has(this.dir)) {
        throw new Error(`cannot write to ${this.dir}`);
      }
      fs.writes.push({ dir: this.dir, data });
      // What tvOS does: the call succeeds and nothing is kept.
      if (fs.lying.has(this.dir)) {
        return;
      }
      fs.files.set(this.key, {
        exists: true,
        contents: data,
        write: () => undefined,
        text: async () => data,
      });
    }
    async text() {
      if (fs.unreadable.has(this.dir)) {
        throw new Error(`cannot read ${this.key}`);
      }
      const file = fs.files.get(this.key);
      if (!file) {
        throw new Error(`no such file: ${this.key}`);
      }
      return file.contents ?? '';
    }
  }

  return { Directory, File, Paths: { document: '/documents', cache: '/caches' } };
});

const ownedStores: Array<Awaited<ReturnType<typeof import('./storage').hydrateSessionStorage>>> =
  [];

// Each launch boots its own store, so the modules load again.
async function launch(): Promise<void> {
  vi.resetModules();
  const { hydrateSessionStorage } = await import('./storage');
  ownedStores.push(await hydrateSessionStorage());
}

const DOC = '/documents/kroma';
const CACHE = '/caches/kroma';
const FILE = 'kroma-session.json';

function store() {
  const installed = ownedStores.at(-1);
  if (!installed) {
    throw new Error('no session store was installed');
  }
  return installed as {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
    removeItem(key: string): void;
  };
}

const onDisk = (dir: string) => {
  const raw = fs.files.get(`${dir}/${FILE}`)?.contents;
  return raw == null ? null : (JSON.parse(raw) as Record<string, string>);
};

beforeEach(() => {
  ownedStores.length = 0;
  fs.lying.clear();
  fs.refusing.clear();
  fs.failing.clear();
  fs.unreadable.clear();
  fs.files.clear();
  fs.created = [];
  fs.writes = [];
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

describe('choosing where to write', () => {
  it('uses the documents directory when the bytes land', async () => {
    await launch();
    store().setItem('session', 'abc');
    expect(onDisk(DOC)).toEqual({ session: 'abc' });
  });

  it('creates the folder it needs', async () => {
    await launch();
    expect(fs.created).toContain(DOC);
  });

  it('leaves a folder that is already there alone', async () => {
    await launch();
    await launch();
    expect(fs.created.filter((path) => path === DOC)).toHaveLength(1);
  });

  it('FALLS BACK to caches when a write reports success and keeps nothing', async () => {
    fs.lying.add(DOC);
    await launch();
    store().setItem('session', 'abc');

    expect(onDisk(DOC)).toBeNull();
    expect(onDisk(CACHE)).toEqual({ session: 'abc' });
  });

  it('falls back when the first location refuses outright', async () => {
    fs.refusing.add('/documents');
    await launch();
    store().setItem('session', 'abc');
    expect(onDisk(CACHE)).toEqual({ session: 'abc' });
  });

  it('probes by WRITING, not by asking', async () => {
    await launch();
    expect(fs.writes.some((w) => w.dir === DOC && w.data === '{}')).toBe(true);
  });

  it('does not clobber a session that is already there', async () => {
    fs.files.set(`${DOC}/${FILE}`, {
      exists: true,
      contents: '{"session":"kept"}',
      write: () => undefined,
      text: async () => '{"session":"kept"}',
    });
    await launch();
    expect(store().getItem('session')).toBe('kept');
  });
});

describe('a device that accepts nothing', () => {
  it('still installs a store, so the app starts', async () => {
    fs.refusing.add('/documents');
    fs.refusing.add('/caches');
    await launch();
    expect(ownedStores).toHaveLength(1);
    expect(() => store().setItem('session', 'abc')).not.toThrow();
    expect(store().getItem('session')).toBe('abc');
  });

  it('keeps working for the rest of the session', async () => {
    fs.refusing.add('/documents');
    fs.refusing.add('/caches');
    await launch();
    store().setItem('a', '1');
    store().setItem('b', '2');
    expect(store().getItem('a')).toBe('1');
    expect(store().getItem('b')).toBe('2');
  });
});

describe('reading what was there', () => {
  it('seeds from the file at boot', async () => {
    fs.files.set(`${DOC}/${FILE}`, {
      exists: true,
      contents: '{"session":"abc","server":"https://attic"}',
      write: () => undefined,
      text: async () => '{"session":"abc","server":"https://attic"}',
    });
    await launch();

    expect(store().getItem('session')).toBe('abc');
    expect(store().getItem('server')).toBe('https://attic');
  });

  it('starts empty rather than failing on a truncated file', async () => {
    fs.files.set(`${DOC}/${FILE}`, {
      exists: true,
      contents: '{"session":"ab',
      write: () => undefined,
      text: async () => '{"session":"ab',
    });
    await launch();
    expect(store().getItem('session')).toBeNull();
    expect(ownedStores).toHaveLength(1);
  });

  it('ignores a file holding something that is not an object', async () => {
    fs.files.set(`${DOC}/${FILE}`, {
      exists: true,
      contents: '"just a string"',
      write: () => undefined,
      text: async () => '"just a string"',
    });
    await launch();
    expect(store().getItem('session')).toBeNull();
  });

  it('starts empty, and says so, when the file cannot be read back', async () => {
    fs.files.set(`${DOC}/${FILE}`, {
      exists: true,
      contents: '{"session":"abc"}',
      write: () => undefined,
      text: async () => '{"session":"abc"}',
    });
    fs.unreadable.add(DOC);
    await launch();

    expect(store().getItem('session')).toBeNull();
    expect(console.warn).toHaveBeenCalledWith(
      '[kroma] session store unreadable, starting empty:',
      expect.any(Error),
    );
    expect(ownedStores).toHaveLength(1);
  });

  it('reports nothing for a key it does not hold', async () => {
    await launch();
    expect(store().getItem('nope')).toBeNull();
  });
});

describe('taking the place of the desktop app', () => {
  const previous = '/documents/../../tv.kroma.desktop/page-store.json';

  function leave(contents: string) {
    fs.files.set(previous, {
      exists: true,
      contents,
      write: () => undefined,
      text: async () => contents,
    });
  }

  it('starts from what it kept, once', async () => {
    leave('{"session":"abc"}');

    await launch();

    expect(store().getItem('session')).toBe('abc');
    expect(onDisk(DOC)).toEqual({ session: 'abc' });
    expect(fs.files.has(previous)).toBe(false);
  });

  it('keeps its own session where it has one', async () => {
    await launch();
    store().setItem('session', 'mine');
    leave('{"session":"abc"}');

    await launch();

    expect(store().getItem('session')).toBe('mine');
    expect(fs.files.has(previous)).toBe(true);
  });

  it('starts empty where what it kept is no store', async () => {
    leave('{"session":{"token":1}}');

    await launch();

    expect(store().getItem('session')).toBeNull();
    expect(onDisk(DOC)).toEqual({});
  });
});

describe('writing', () => {
  it('keeps memory and disk in step', async () => {
    await launch();
    store().setItem('session', 'abc');
    expect(store().getItem('session')).toBe('abc');
    expect(onDisk(DOC)).toEqual({ session: 'abc' });
  });

  it('removes from both', async () => {
    await launch();
    store().setItem('session', 'abc');
    store().removeItem('session');
    expect(store().getItem('session')).toBeNull();
    expect(onDisk(DOC)).toEqual({});
  });

  it('does not throw when the write fails, and does not do it silently', async () => {
    await launch();
    fs.failing.add(DOC);
    expect(() => store().setItem('session', 'abc')).not.toThrow();
    expect(store().getItem('session')).toBe('abc');
    expect(console.warn).toHaveBeenCalledWith(
      '[kroma] session store write failed:',
      expect.any(Error),
    );
  });
});

describe('bootstrap ownership', () => {
  it('keeps each bootstrap’s memory and file target attached to its own store', async () => {
    const { hydrateSessionStorage } = await import('./storage');
    ownedStores.push(await hydrateSessionStorage());
    const first = store();
    first.setItem('first', 'document');
    fs.refusing.add('/documents');
    ownedStores.push(await hydrateSessionStorage());
    const second = store();
    expect(second).not.toBe(first);
    expect(second.getItem('first')).toBeNull();
    second.setItem('second', 'cache');
    first.setItem('first', 'still-document');
    expect(onDisk(DOC)).toEqual({ first: 'still-document' });
    expect(onDisk(CACHE)).toEqual({ second: 'cache' });
  });
});
