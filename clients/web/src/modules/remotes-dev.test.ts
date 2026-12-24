import { ModuleInfo } from '@kromatv/client/modules';
import { ModuleRegistry } from '@kromatv/module-sdk';
import { afterEach, expect, it, vi } from 'vitest';
import type { RemoteLoaders } from './remote-loaders';
import { createRuntimeRemotes } from './remotes';

const DEV_ENTRY = 'http://127.0.0.1:5199/src/module.tsx';

const BUNDLED = ModuleInfo.parse({
  id: 'tv.kroma.notes',
  name: 'Notes',
  enabled: true,
  frontend: { revision: '3f2a9c1d8e7b6a50', shared: { react: ['lazy'] } },
});
const SERVED = ModuleInfo.parse({ ...BUNDLED, devEntry: DEV_ENTRY });

function loaders(importRemote: RemoteLoaders['importRemote']) {
  return {
    provideShared: vi.fn(async () => ({ react: { version: '19' } })),
    provideEntryShared: vi.fn(async () => ({})),
    readDeclaration: vi.fn(async () => null),
    importRemote,
  };
}

const notes = vi.fn(async () => ({ default: { id: 'tv.kroma.notes', version: '1.0.0' } }));

afterEach(() => {
  vi.unstubAllGlobals();
});

it('loads a module from the entry kroma dev serves, handing it every shared module', async () => {
  vi.stubGlobal('window', { location: { origin: 'http://localhost:3000' } });
  const remotes = createRuntimeRemotes(async () => [SERVED]);
  const given = loaders(notes);

  const added = await remotes.loadRuntimeRemotes(new ModuleRegistry(), given);

  expect(added).toEqual(['tv.kroma.notes']);
  expect(notes).toHaveBeenCalledWith(DEV_ENTRY);
  expect(given.provideShared).toHaveBeenCalled();
  expect(given.provideEntryShared).not.toHaveBeenCalled();
  expect(given.readDeclaration).not.toHaveBeenCalled();
  expect(remotes.isDevRemote('tv.kroma.notes')).toBe(true);
});

it('treats a module loaded from its installed bundle as no dev remote', async () => {
  vi.stubGlobal('window', { location: { origin: 'http://localhost:3000' } });
  const remotes = createRuntimeRemotes(async () => [BUNDLED]);

  await remotes.loadRuntimeRemotes(new ModuleRegistry(), loaders(notes));

  expect(remotes.isLoadedRemote('tv.kroma.notes')).toBe(true);
  expect(remotes.isDevRemote('tv.kroma.notes')).toBe(false);
});

it('forgets that a module came from kroma dev once the remote is forgotten', async () => {
  vi.stubGlobal('window', { location: { origin: 'http://localhost:3000' } });
  const remotes = createRuntimeRemotes(async () => [SERVED]);
  await remotes.loadRuntimeRemotes(new ModuleRegistry(), loaders(notes));

  remotes.forgetRemote('tv.kroma.notes');

  expect(remotes.isDevRemote('tv.kroma.notes')).toBe(false);
});
