import { modulesQuery } from '@kromatv/app';
import type { KromaClient } from '@kromatv/client';
import type { ModuleInfo } from '@kromatv/client/modules';
import { type KromaModule, type ModuleRegistry, settleModules } from '@kromatv/module-sdk';
import type { QueryClient } from '@tanstack/react-query';
import { DEFAULT_LOADERS, type RemoteLoaders } from './remote-loaders';
import { type RemoteSpec, remotesOf } from './remote-specs';
import { createSharedGate } from './shared-gate';

interface Shelf {
  readonly loaded: Set<string>;
  readonly dev: Set<string>;
  readonly shared: ReturnType<typeof createSharedGate>;
  loaders: RemoteLoaders;
  disposed: boolean;
}

const warn = (what: string, ...why: unknown[]) => console.warn(`[modules] ${what}`, ...why);

/** Reads the module list into `queryClient` once `client` holds a session, so
 *  the list travels with the first page's data rather than after the signed-in
 *  tree mounts. A no-op without a session. */
export function prefetchModules(queryClient: QueryClient, client: KromaClient): Promise<void> {
  if (!client.hasAuth) {
    return Promise.resolve();
  }
  return queryClient.prefetchQuery(modulesQuery(client));
}

async function discover(listModules: () => Promise<readonly ModuleInfo[]>): Promise<RemoteSpec[]> {
  try {
    return remotesOf(await listModules());
  } catch (error) {
    warn('remote discovery failed', error);
    return [];
  }
}

async function importEntry(spec: RemoteSpec, loaders: RemoteLoaders): Promise<KromaModule | null> {
  try {
    const module = (await loaders.importRemote(spec.entry)).default;
    if (module) {
      return module;
    }
    warn(`runtime remote "${spec.id}" has no default export`);
  } catch (error) {
    warn(`runtime remote "${spec.id}" failed to load`, error);
  }
  return null;
}

function forget({ loaded, dev }: Shelf, id: string): void {
  loaded.delete(id);
  dev.delete(id);
}

async function fetchRemote(shelf: Shelf, spec: RemoteSpec): Promise<KromaModule | null> {
  shelf.loaded.add(spec.id);
  const module = await importEntry(spec, shelf.loaders);
  if (module === null) {
    shelf.loaded.delete(spec.id);
  } else if (spec.dev) {
    shelf.dev.add(spec.id);
  }
  return module;
}

async function fetchRemotes(shelf: Shelf, specs: readonly RemoteSpec[]): Promise<KromaModule[]> {
  if (specs.length === 0 || !(await shelf.shared.provideFor(specs, shelf.loaders))) {
    return [];
  }
  const wanted = shelf.disposed ? [] : specs;
  const fetched = await Promise.all(wanted.map((spec) => fetchRemote(shelf, spec)));
  return fetched.filter((module) => module !== null);
}

function settle(shelf: Shelf, registry: ModuleRegistry, fresh: KromaModule[]): string[] {
  return settleModules(registry, fresh, (id, why) => {
    forget(shelf, id);
    warn(`runtime remote "${id}" unregistered: ${why}`);
  });
}

const runsAtStart = ({ setup, exports }: KromaModule) => Boolean(setup ?? exports);

const canLoad = (shelf: Shelf) => !shelf.disposed && typeof window !== 'undefined';

/** Remote loading state belongs to one mounted module host, reading the
 *  installed set through `listModules`. */
export function createRuntimeRemotes(listModules: () => Promise<readonly ModuleInfo[]>) {
  const shelf: Shelf = {
    loaded: new Set(),
    dev: new Set(),
    shared: createSharedGate((error) => warn('shared modules failed to load', error)),
    loaders: DEFAULT_LOADERS,
    disposed: false,
  };

  /** Load any not-yet-loaded frontend remotes into `registry` and return the ids
   *  newly registered. Each entry is handed only what it declared it reads as it
   *  loads; a module that runs code at start (`setup`, `exports`) gets the full
   *  set first. Re-callable, best-effort, and a no-op during SSR. */
  async function loadRuntimeRemotes(
    registry: ModuleRegistry,
    given: RemoteLoaders = shelf.loaders,
  ): Promise<string[]> {
    shelf.loaders = given;
    const specs = canLoad(shelf) ? await discover(listModules) : [];
    const fresh = specs.filter(({ id }) => !shelf.disposed && !shelf.loaded.has(id));
    const modules = await fetchRemotes(shelf, fresh);
    if (modules.some(runsAtStart)) {
      await shelf.shared.ready(shelf.loaders);
    }
    return shelf.disposed ? [] : settle(shelf, registry, modules);
  }

  return {
    loadRuntimeRemotes,
    ready: () => shelf.shared.ready(shelf.loaders),
    /** Whether this module's frontend was loaded as a runtime remote. */
    isLoadedRemote: (id: string) => shelf.loaded.has(id),
    /** Whether this module's frontend came from the entry `kroma dev` serves. */
    isDevRemote: (id: string) => shelf.dev.has(id),
    /** Forget a remote so a later reinstall re-loads it; the already-loaded code
     *  stays in memory. */
    forgetRemote: (id: string) => forget(shelf, id),
    dispose() {
      shelf.disposed = true;
      shelf.loaded.clear();
      shelf.dev.clear();
    },
  };
}
