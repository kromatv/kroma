import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadLocalePref, saveLocalePref } from '../../core/session';
import { MemStorage } from '../../core/session/storage.fixture';
import { UserId } from './ids';
import {
  clearSession,
  createAccountStorage,
  forgetAccount,
  forgetServer,
  loadAccounts,
  loadServers,
  loadSession,
  migrateStorage,
  saveServer,
  saveSession,
  touchServer,
} from './remembered';
import type { User } from './schemas';
import { normalizeServerUrl } from './server-url';
import type { StoredSession } from './stored-session';

let store: MemStorage;

beforeEach(() => {
  store = new MemStorage();
  vi.stubGlobal('localStorage', store);
});

const U = (id: string): User => ({
  id: UserId.parse(id),
  email: '',
  username: id,
  permissions: [],
  createdAt: '',
  hasPin: false,
});
const session = (id: string, serverUrl?: string): StoredSession => ({
  accessToken: `tok-${id}`,
  user: U(id),
  serverUrl,
});

describe('normalizeServerUrl', () => {
  it('strips trailing slashes and tolerates null/undefined', () => {
    expect(normalizeServerUrl('http://nas:4040/')).toBe('http://nas:4040');
    expect(normalizeServerUrl('http://nas:4040///')).toBe('http://nas:4040');
    expect(normalizeServerUrl('http://nas:4040')).toBe('http://nas:4040');
    expect(normalizeServerUrl('http://nas/a/')).toBe('http://nas/a');
    expect(normalizeServerUrl(null)).toBe('');
    expect(normalizeServerUrl(undefined)).toBe('');
  });
});

describe('active session', () => {
  it('saves and loads the active session and remembers the account', () => {
    saveSession(session('u1'));
    expect(loadSession()?.user.id).toBe('u1');
    expect(loadAccounts().map((a) => a.user.id)).toEqual(['u1']);
  });

  it('returns null when there is no session', () => {
    expect(loadSession()).toBeNull();
  });

  it('de-dupes the remembered account by (user, scope), newest first', () => {
    saveSession(session('u1'));
    saveSession(session('u2'));
    saveSession(session('u1'));
    expect(loadAccounts().map((a) => a.user.id)).toEqual(['u1', 'u2']);
  });

  it('de-dupes an account whose server is spelled with a trailing slash', () => {
    saveSession(session('u1', 'http://a'));
    saveSession(session('u1', 'http://a/'));
    expect(loadAccounts()).toHaveLength(1);
  });

  it('saves the server of the session, and none for a client that knows only one', () => {
    saveSession(session('u1'));
    expect(loadServers()).toEqual([]);
    saveSession(session('u1', 'http://a/'));
    expect(loadServers().map((s) => s.url)).toEqual(['http://a']);
  });

  it('keeps same user id on different servers as distinct profiles', () => {
    saveSession(session('u1', 'http://a'));
    saveSession(session('u1', 'http://b'));
    expect(loadAccounts().map((a) => a.serverUrl)).toEqual(['http://b', 'http://a']);
  });

  it('keeps one profile for an account that a restored backup gave another id', () => {
    saveSession(session('u2'));
    saveSession(session('u1'));

    saveSession({ ...session('u1'), user: U('restored') });

    expect(loadAccounts().map((a) => a.user.id)).toEqual(['restored', 'u2']);
  });

  it('clearSession drops only the active session, not the roster', () => {
    saveSession(session('u1'));
    clearSession();
    expect(loadSession()).toBeNull();
    expect(loadAccounts()).toHaveLength(1);
  });
});

describe('forgetAccount', () => {
  it('removes a remembered account and clears the active session when it matches', () => {
    saveSession(session('u1'));
    forgetAccount(UserId.parse('u1'));
    expect(loadAccounts()).toHaveLength(0);
    expect(loadSession()).toBeNull();
  });

  it('scopes the removal to a server when one is given', () => {
    saveSession(session('u1', 'http://a'));
    saveSession(session('u1', 'http://b'));
    forgetAccount(UserId.parse('u1'), 'http://a/');
    expect(loadAccounts().map((a) => a.serverUrl)).toEqual(['http://b']);
    expect(loadSession()?.serverUrl).toBe('http://b');
  });

  it('removes the account from every server when none is given, and leaves the others', () => {
    saveSession(session('u2', 'http://a'));
    saveSession(session('u1', 'http://a'));
    saveSession(session('u1', 'http://b'));
    forgetAccount(UserId.parse('u1'));
    expect(loadAccounts().map((a) => a.user.id)).toEqual(['u2']);
    expect(loadSession()).toBeNull();
  });
});

describe('saved servers', () => {
  it('adds, orders by recency, and touches servers', () => {
    saveServer({ url: 'http://a', name: 'A', lastUsedAt: 100 });
    saveServer({ url: 'http://b', name: 'B', lastUsedAt: 200 });
    expect(loadServers().map((s) => s.url)).toEqual(['http://b', 'http://a']);
    touchServer('http://a');
    expect(loadServers()[0]?.url).toBe('http://a');
  });

  it('orders by last use whatever the order they were saved in', () => {
    saveServer({ url: 'http://a', lastUsedAt: 300 });
    saveServer({ url: 'http://b', lastUsedAt: 100 });
    saveServer({ url: 'http://c', lastUsedAt: 200 });
    expect(loadServers().map((s) => s.url)).toEqual(['http://a', 'http://c', 'http://b']);
  });

  it('takes an empty name and a last use of zero as given', () => {
    saveServer({ url: 'http://a', name: 'A', lastUsedAt: 100 });
    saveServer({ url: 'http://a', name: '', lastUsedAt: 0 });
    expect(loadServers()).toEqual([{ url: 'http://a', name: '', lastUsedAt: 0 }]);
  });

  it('is idempotent on the normalized URL and preserves a known name', () => {
    saveServer({ url: 'http://a', name: 'A' });
    saveServer({ url: 'http://a/' });
    const list = loadServers();
    expect(list).toHaveLength(1);
    expect(list[0]?.name).toBe('A');
  });

  it('keeps the name and the last use of a server that is saved again without them', () => {
    saveServer({ url: 'http://a', name: 'A', lastUsedAt: 100 });
    expect(saveServer({ url: 'http://a' })).toEqual([
      { url: 'http://a', name: 'A', lastUsedAt: 100 },
    ]);
    expect(saveServer({ url: 'http://a', name: 'B', lastUsedAt: 200 })).toEqual([
      { url: 'http://a', name: 'B', lastUsedAt: 200 },
    ]);
  });

  it('forgetServer leaves the other servers and their accounts', () => {
    saveSession(session('u1', 'http://a'));
    saveSession(session('u2', 'http://b'));
    forgetServer('http://a/');
    expect(loadServers().map((s) => s.url)).toEqual(['http://b']);
    expect(loadAccounts().map((a) => a.user.id)).toEqual(['u2']);
  });

  it('forgetServer drops the server, its accounts, and a matching active session', () => {
    saveServer({ url: 'http://a' });
    saveSession(session('u1', 'http://a'));
    forgetServer('http://a');
    expect(loadServers()).toHaveLength(0);
    expect(loadAccounts()).toHaveLength(0);
    expect(loadSession()).toBeNull();
  });

  it('forgetServer leaves a session signed into another server standing', () => {
    saveServer({ url: 'http://a' });
    saveSession(session('u1', 'http://b'));
    forgetServer('http://a');
    expect(loadSession()?.user.id).toBe('u1');
  });

  it('reads a stored server that predates the recency stamp as never used', () => {
    store.setItem('kroma.servers', JSON.stringify([{ url: 'http://a/' }]));
    expect(loadServers()).toEqual([{ url: 'http://a', name: null, lastUsedAt: 0 }]);
  });
});

describe('migrateStorage', () => {
  it('seeds servers, stamps accounts/session and drops the legacy key', () => {
    store.setItem('kroma.serverUrl', 'http://old/');
    store.setItem('kroma.accounts', JSON.stringify([{ accessToken: 't', user: { id: 'u1' } }]));
    store.setItem('kroma.session', JSON.stringify({ accessToken: 't', user: { id: 'u1' } }));

    migrateStorage();

    expect(loadServers().map((s) => s.url)).toEqual(['http://old']);
    expect(loadAccounts()[0]?.serverUrl).toBe('http://old');
    expect(loadSession()?.serverUrl).toBe('http://old');
    expect(store.getItem('kroma.serverUrl')).toBeNull();
  });

  it('is a no-op without a legacy key', () => {
    migrateStorage();
    expect(loadServers()).toHaveLength(0);
  });

  it('seeds a server that was never named, and writes nothing nobody had', () => {
    store.setItem('kroma.serverUrl', 'http://old');

    migrateStorage();

    expect(loadServers()).toEqual([
      { url: 'http://old', name: null, lastUsedAt: expect.any(Number) },
    ]);
    expect(store.getItem('kroma.accounts')).toBeNull();
    expect(store.getItem('kroma.session')).toBeNull();
  });

  it('stamps only the accounts that had no server', () => {
    store.setItem('kroma.serverUrl', 'http://old');
    store.setItem('kroma.accounts', JSON.stringify([session('u1'), session('u2', 'http://new')]));

    migrateStorage();

    expect(loadAccounts().map((a) => a.serverUrl)).toEqual(['http://old', 'http://new']);
    expect(loadSession()).toBeNull();
  });

  it('leaves an already-scoped store alone but still drops the legacy key', () => {
    store.setItem('kroma.serverUrl', 'http://old');
    store.setItem(
      'kroma.servers',
      JSON.stringify([{ url: 'http://new', name: 'N', lastUsedAt: 5 }]),
    );
    const scoped = { accessToken: 't', user: { id: 'u1' }, serverUrl: 'http://new' };
    store.setItem('kroma.accounts', JSON.stringify([scoped]));
    store.setItem('kroma.session', JSON.stringify(scoped));

    migrateStorage();

    expect(loadServers().map((s) => s.url)).toEqual(['http://new']);
    expect(loadAccounts()[0]?.serverUrl).toBe('http://new');
    expect(loadSession()?.serverUrl).toBe('http://new');
    expect(store.getItem('kroma.serverUrl')).toBeNull();
  });
});

describe('malformed storage', () => {
  it('falls back gracefully on unparseable JSON', () => {
    store.setItem('kroma.session', '{not json');
    expect(loadSession()).toBeNull();
  });

  it('reads a roster that is valid JSON but not a list as an empty roster', () => {
    store.setItem('kroma.accounts', '{"0":"tampered"}');
    expect(loadAccounts()).toEqual([]);
    expect(() => saveSession(session('a'))).not.toThrow();
    expect(loadAccounts().map((a) => a.user.id)).toEqual(['a']);
  });

  it('drops roster entries whose account is not an account', () => {
    store.setItem(
      'kroma.accounts',
      JSON.stringify([{ accessToken: 'tok', user: 'not-an-object' }, session('b')]),
    );
    expect(loadAccounts().map((a) => a.user.id)).toEqual(['b']);
  });

  it('reads a session whose user is not an account as signed out', () => {
    store.setItem('kroma.session', JSON.stringify({ accessToken: 'tok', user: 42 }));
    expect(loadSession()).toBeNull();
  });

  it('reads a server list that is not a list as no saved servers', () => {
    store.setItem('kroma.servers', '"https://tv.example"');
    expect(loadServers()).toEqual([]);
  });

  it('migrates over a roster that is not a list without throwing', () => {
    store.setItem('kroma.serverUrl', 'https://tv.example/');
    store.setItem('kroma.accounts', '17');
    expect(() => migrateStorage()).not.toThrow();
    expect(loadServers().map((s) => s.url)).toEqual(['https://tv.example']);
  });
});

describe('a store that refuses to answer', () => {
  it('degrades to signed-out when reading localStorage itself throws', () => {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() {
        throw new Error('access denied');
      },
    });
    expect(loadSession()).toBeNull();
    expect(loadAccounts()).toEqual([]);
    expect(loadLocalePref()).toBeNull();
    expect(() => saveSession(session('u1'))).not.toThrow();
    expect(() => saveLocalePref('fr')).not.toThrow();
    expect(() => clearSession()).not.toThrow();
    expect(() => migrateStorage()).not.toThrow();
  });

  it('degrades when the installed device store throws on every read', () => {
    const backend = {
      getItem() {
        throw new Error('device store unavailable');
      },
      setItem() {
        throw new Error('device store unavailable');
      },
      removeItem() {
        throw new Error('device store unavailable');
      },
    };
    expect(loadLocalePref(backend)).toBeNull();
    expect(() => createAccountStorage(backend).migrateStorage()).not.toThrow();
    expect(() => saveLocalePref('fr', backend)).not.toThrow();
  });
});

it('keeps active sessions and remembered accounts on their explicit storage root', () => {
  const a = createAccountStorage(new MemStorage());
  const b = createAccountStorage(new MemStorage());
  a.saveSession(session('alice'));
  b.saveSession(session('bob'));
  expect(a.loadSession()?.user.id).toBe('alice');
  expect(b.loadSession()?.user.id).toBe('bob');
  expect(loadSession()).toBeNull();
  a.clearSession();
  expect(a.loadSession()).toBeNull();
  expect(b.loadSession()?.user.id).toBe('bob');
  expect(a.loadAccounts().map((value) => value.user.id)).toEqual(['alice']);
});
