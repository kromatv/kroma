import { ModuleInfo } from '@kromatv/client/modules';
import { ModuleRegistry, SHARED_GLOBAL } from '@kromatv/module-sdk';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RemoteLoaders } from './remote-loaders';
import { createRuntimeRemotes } from './remotes';

const NOTES = ModuleInfo.parse({
  id: 'notes',
  name: 'Notes',
  enabled: true,
  feRemote: { module: './entry.js' },
});

const listNotes = () => vi.fn(async (): Promise<ModuleInfo[]> => [NOTES]);

function loaders(overrides: Partial<RemoteLoaders> = {}) {
  return {
    provideShared: vi.fn(async () => ({})),
    provideEntryShared: vi.fn(async () => ({})),
    readDeclaration: vi.fn(async () => ({ react: ['lazy'] })),
    importRemote: vi.fn(async () => ({ default: { id: 'notes', version: '1.0.0' } })),
    ...overrides,
  };
}

const offline = () => Promise.reject(new Error('offline'));

let warned: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  vi.stubGlobal('window', { location: { origin: 'http://localhost:3000' } });
  warned = vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  Reflect.deleteProperty(globalThis, SHARED_GLOBAL);
});

describe('a host that leaves while its remotes load', () => {
  it('lists nothing once it is gone', async () => {
    const list = listNotes();
    const remotes = createRuntimeRemotes(list);
    remotes.dispose();

    const added = await remotes.loadRuntimeRemotes(new ModuleRegistry(), loaders());

    expect(added).toEqual([]);
    expect(list).not.toHaveBeenCalled();
  });

  it('provides nothing when it left during the listing', async () => {
    const given = loaders();
    const remotes = createRuntimeRemotes(async () => {
      remotes.dispose();
      return [NOTES];
    });

    const added = await remotes.loadRuntimeRemotes(new ModuleRegistry(), given);

    expect(added).toEqual([]);
    expect(given.readDeclaration).not.toHaveBeenCalled();
    expect(given.provideShared).not.toHaveBeenCalled();
  });

  it('imports nothing when it left while the shared modules loaded', async () => {
    const remotes = createRuntimeRemotes(listNotes());
    const given = loaders({
      provideEntryShared: async () => {
        remotes.dispose();
        return {};
      },
    });

    const added = await remotes.loadRuntimeRemotes(new ModuleRegistry(), given);

    expect(added).toEqual([]);
    expect(given.importRemote).not.toHaveBeenCalled();
    expect(remotes.isLoadedRemote('notes')).toBe(false);
  });

  it('forgets every remote it had loaded', async () => {
    const remotes = createRuntimeRemotes(async () => [{ ...NOTES, devEntry: 'http://dev/entry' }]);
    await remotes.loadRuntimeRemotes(new ModuleRegistry(), loaders());

    remotes.dispose();

    expect(remotes.isLoadedRemote('notes')).toBe(false);
    expect(remotes.isDevRemote('notes')).toBe(false);
  });
});

describe('a remote that does not register', () => {
  it('is named in a warning and free to retry when its entry exports nothing', async () => {
    const remotes = createRuntimeRemotes(listNotes());
    const given = loaders({ importRemote: async () => ({}) });

    const added = await remotes.loadRuntimeRemotes(new ModuleRegistry(), given);

    expect(added).toEqual([]);
    expect(remotes.isLoadedRemote('notes')).toBe(false);
    expect(warned).toHaveBeenCalledWith('[modules] runtime remote "notes" has no default export');
  });

  it('comes back on the next load once its entry answers', async () => {
    const remotes = createRuntimeRemotes(listNotes());
    const registry = new ModuleRegistry();
    const failing = loaders({ importRemote: () => Promise.reject(new Error('offline')) });
    await remotes.loadRuntimeRemotes(registry, failing);

    const added = await remotes.loadRuntimeRemotes(registry, loaders());

    expect(added).toEqual(['notes']);
    expect(warned).toHaveBeenCalledWith(
      '[modules] runtime remote "notes" failed to load',
      new Error('offline'),
    );
  });

  it('says which dependency it missed', async () => {
    const remotes = createRuntimeRemotes(listNotes());
    const needy = { id: 'notes', version: '1.0.0', dependencies: { nope: '*' } };
    const given = loaders({ importRemote: async () => ({ default: needy }) });

    await remotes.loadRuntimeRemotes(new ModuleRegistry(), given);

    expect(warned).toHaveBeenCalledWith(
      '[modules] runtime remote "notes" unregistered: depends on "nope", which is not installed',
    );
  });
});

describe('a load that runs a second time', () => {
  it('imports an entry it already holds only once', async () => {
    const remotes = createRuntimeRemotes(listNotes());
    const registry = new ModuleRegistry();
    const given = loaders();
    await remotes.loadRuntimeRemotes(registry, given);

    const added = await remotes.loadRuntimeRemotes(registry);

    expect(added).toEqual([]);
    expect(given.importRemote).toHaveBeenCalledOnce();
    expect(given.provideEntryShared).toHaveBeenCalledOnce();
  });

  it('asks for the full shared set again after it failed', async () => {
    const remotes = createRuntimeRemotes(listNotes());
    const undeclared = { readDeclaration: async () => null };
    await remotes.loadRuntimeRemotes(
      new ModuleRegistry(),
      loaders({ ...undeclared, provideShared: offline }),
    );
    const online = loaders(undeclared);

    const added = await remotes.loadRuntimeRemotes(new ModuleRegistry(), online);

    expect(added).toEqual(['notes']);
    expect(online.provideShared).toHaveBeenCalledOnce();
  });

  it('hands a later entry the full set it already holds, reading no declaration', async () => {
    const remotes = createRuntimeRemotes(listNotes().mockResolvedValueOnce([]));
    const given = loaders();
    await remotes.loadRuntimeRemotes(new ModuleRegistry(), given);
    await remotes.ready();

    await remotes.loadRuntimeRemotes(new ModuleRegistry());

    expect(given.readDeclaration).not.toHaveBeenCalled();
    expect(given.provideEntryShared).not.toHaveBeenCalled();
    expect(given.importRemote).toHaveBeenCalledOnce();
  });
});
