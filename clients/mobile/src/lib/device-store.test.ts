import { beforeEach, describe, expect, it, vi } from 'vitest';

const FILE = '/documents/kroma/kroma-prefs.json';
const DRAFT = '/documents/kroma/draft.kroma-prefs.json';

const phone = {
  files: new Map<string, string>(),
  folders: new Set<string>(),
  noDocuments: false,
  full: false,
  locked: false,
};

class FakeDirectory {
  readonly path: string;
  constructor(...parts: string[]) {
    if (phone.noDocuments) {
      throw new Error('no document directory');
    }
    this.path = parts.join('/');
  }
  get exists() {
    return phone.folders.has(this.path);
  }
  create() {
    if (this.exists) {
      throw new Error('already there');
    }
    phone.folders.add(this.path);
  }
}

class FakeFile {
  readonly path: string;
  constructor(dir: FakeDirectory, name: string) {
    this.path = `${dir.path}/${name}`;
  }
  get exists() {
    return phone.files.has(this.path);
  }
  writeSync(body: string) {
    phone.files.set(this.path, phone.full ? body.slice(0, 3) : body);
    if (phone.full) {
      throw new Error('disk full');
    }
  }
  moveSync(to: FakeFile) {
    phone.files.set(to.path, this.textSync());
    phone.files.delete(this.path);
  }
  textSync() {
    if (phone.locked) {
      throw new Error('the phone is locked');
    }
    return phone.files.get(this.path) ?? '';
  }
}

vi.mock('expo-file-system', () => ({ Directory: FakeDirectory, File: FakeFile }));
vi.mock('#mobile/lib/phone-folders', () => ({
  privateFolder: (name: string) => `/documents/${name}`,
}));

const { createDeviceStore } = await import('./device-store');

const keeps = (text: string) => phone.files.set(FILE, text);

const kept = (): unknown => JSON.parse(phone.files.get(FILE) ?? 'null');

beforeEach(() => {
  phone.files.clear();
  phone.folders.clear();
  phone.noDocuments = false;
  phone.full = false;
  phone.locked = false;
});

describe('the preferences a phone keeps', () => {
  it('are read back once written, in this launch and in the next', () => {
    const store = createDeviceStore();
    const before = store.getItem('kroma:theme');

    store.setItem('kroma:theme', 'light');

    expect(before).toBeNull();
    expect(store.getItem('kroma:theme')).toBe('light');
    expect(createDeviceStore().getItem('kroma:theme')).toBe('light');
    expect([...phone.files.keys()]).toEqual([FILE]);
  });

  it('forget a removed key, on disk as well as in memory', () => {
    keeps('{"kroma:theme":"dark","other":"x"}');
    const store = createDeviceStore();

    store.removeItem('kroma:theme');

    expect(store.getItem('kroma:theme')).toBeNull();
    expect(kept()).toEqual({ other: 'x' });
  });

  it.each(['not json at all', '{"kroma:theme":{"nested":true}}'])(
    'start empty when the file says %s',
    (text) => {
      keeps(text);

      expect(createDeviceStore().getItem('kroma:theme')).toBeNull();
    },
  );

  it('are read from the draft an iPhone had no time to put in place', () => {
    phone.files.set(DRAFT, '{"kroma:theme":"dark"}');

    expect(createDeviceStore().getItem('kroma:theme')).toBe('dark');
  });

  it('are never written over while the phone cannot read them', () => {
    keeps('{"kroma:theme":"dark"}');
    const store = createDeviceStore();
    phone.locked = true;

    const whileLocked = store.getItem('kroma:theme');
    store.setItem('kroma:lang', 'fr');
    phone.locked = false;
    store.setItem('other', 'x');

    expect(whileLocked).toBeNull();
    expect(kept()).toEqual({ 'kroma:theme': 'dark', 'kroma:lang': 'fr', other: 'x' });
  });

  it('are served from memory when the phone has no place for them', () => {
    phone.noDocuments = true;
    const store = createDeviceStore();

    store.setItem('kroma:theme', 'light');

    expect(store.getItem('kroma:theme')).toBe('light');
    expect(phone.files.size).toBe(0);
  });

  it('stay as they were on disk when a write fails, and say so', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    keeps('{"kroma:theme":"dark"}');
    const store = createDeviceStore();
    phone.full = true;

    store.setItem('kroma:theme', 'light');

    expect(store.getItem('kroma:theme')).toBe('light');
    expect(kept()).toEqual({ 'kroma:theme': 'dark' });
    expect(warn).toHaveBeenCalledWith(
      '[kroma] preference store write failed:',
      new Error('disk full'),
    );
  });
});
