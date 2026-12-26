// Vite inlines `VITE_KROMA_SERVER`, so it is empty under the runner.

import { beforeEach, describe, expect, it, vi } from 'vitest';

const calls = vi.hoisted(() => ({ order: [] as string[] }));
const saved = vi.hoisted(() => ({ list: [] as Array<{ url: string }> }));

const migrateStorage = vi.hoisted(() =>
  vi.fn(() => {
    calls.order.push('migrate');
  }),
);
const loadServers = vi.hoisted(() =>
  vi.fn(() => {
    calls.order.push('load');
    return saved.list;
  }),
);
const saveServer = vi.hoisted(() =>
  vi.fn((server: { url: string }) => {
    calls.order.push('save');
    saved.list = [...saved.list, server];
    return saved.list;
  }),
);
vi.mock('@kromatv/client/accounts', () => ({
  createAccountStorage: () => ({ migrateStorage, loadServers, saveServer }),
}));

type Mod = typeof import('./server');

// The module reads its default once, as it loads.
async function launch(): Promise<Mod> {
  vi.resetModules();
  return await import('./server');
}

beforeEach(() => {
  calls.order = [];
  saved.list = [];
});

describe('the one-time migration', () => {
  it('runs on every launch', async () => {
    const { initialServers } = await launch();
    initialServers();
    expect(migrateStorage).toHaveBeenCalledOnce();
  });

  it('runs BEFORE the list is read', async () => {
    const { initialServers } = await launch();
    initialServers();
    expect(calls.order.indexOf('migrate')).toBeLessThan(calls.order.indexOf('load'));
  });
});

describe('a device with servers already saved', () => {
  it('starts with them', async () => {
    saved.list = [{ url: 'https://attic' }, { url: 'https://salon' }];
    const { initialServers } = await launch();
    expect(initialServers()).toEqual([{ url: 'https://attic' }, { url: 'https://salon' }]);
  });

  it('adds nothing on top of them', async () => {
    saved.list = [{ url: 'https://attic' }];
    const { initialServers } = await launch();
    expect(saveServer).not.toHaveBeenCalled();
    expect(initialServers()).toEqual([{ url: 'https://attic' }]);
  });
});

describe('a fresh install', () => {
  it('starts empty on a build with no default', async () => {
    const { initialServers } = await launch();
    expect(initialServers()).toEqual([]);
    expect(saveServer).not.toHaveBeenCalled();
  });

  it('keeps the server a build was made for', async () => {
    vi.stubEnv('VITE_KROMA_SERVER', 'https://attic');
    const { initialServers } = await launch();
    expect(initialServers()).toEqual([{ url: 'https://attic' }]);
  });
});
