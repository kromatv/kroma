import { modulesQuery } from '@kromatv/app';
import type { KromaClient } from '@kromatv/client';
import type { ModuleInfo } from '@kromatv/client/modules';
import { type KromaModule, type ModuleRegistry, settleModules } from '@kromatv/module-sdk';
import type { QueryClient } from '@tanstack/react-query';
import { DEFAULT_LOADERS, type RemoteLoaders } from './remote-loaders';
import { type RemoteSpec, remotesOf } from './remote-specs';
import { createSharedGate } from './shared-gate';

interface Shelf {
  readonly loaded: Map<string, string>;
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

async function discover(
  listModules: () => Promise<readonly ModuleInfo[]>,
): Promise<readonly ModuleInfo[] | null> {
  try {
    return await listModules();
  } catch (error) {
    warn('remote discovery failed', error);
    return null;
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
  shelf.loaded.set(spec.id, spec.entry);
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

/** The modules of the shelf that `listed` no longer names, or serves from
 *  another entry. */
function outdatedIn({ loaded }: Shelf, listed: readonly ModuleInfo[]): string[] {
  const served = new Map(remotesOf(listed).map(({ id, entry }) => [id, entry]));
  const installed = new Set<string>(listed.map(({ id }) => id));
  return [...loaded.keys()].filter(
    (id) => !installed.has(id) || (served.get(id) ?? loaded.get(id)) !== loaded.get(id),
  );
}

function dropOutdated(shelf: Shelf, registry: ModuleRegistry, listed: readonly ModuleInfo[]): void {
  for (const id of outdatedIn(shelf, listed)) {
    registry.unregister(id);
    forget(shelf, id);
  }
}

const runsAtStart = ({ setup, exports }: KromaModule) => Boolean(setup ?? exports);

const canLoad = (shelf: Shelf) => !shelf.disposed && typeof window !== 'undefined';

/** Remote loading state belongs to one mounted module host, reading the
 *  installed set through `listModules`. */
export function createRuntimeRemotes(listModules: () => Promise<readonly ModuleInfo[]>) {
  const shelf: Shelf = {
    loaded: new Map(),
    dev: new Set(),
    shared: createSharedGate((error) => warn('shared modules failed to load', error)),
    loaders: DEFAULT_LOADERS,
    disposed: false,
  };

  async function loadRuntimeRemotes(
    registry: ModuleRegistry,
    given: RemoteLoaders = shelf.loaders,
  ): Promise<string[]> {
    shelf.loaders = given;
    const listed = canLoad(shelf) ? await discover(listModules) : null;
    if (!listed || shelf.disposed) {
      return [];
    }
    dropOutdated(shelf, registry, listed);
    const fresh = remotesOf(listed).filter(({ id }) => !shelf.loaded.has(id));
    const modules = await fetchRemotes(shelf, fresh);
    if (modules.some(runsAtStart)) {
      await shelf.shared.ready(shelf.loaders);
    }
    return shelf.disposed ? [] : settle(shelf, registry, modules);
  }

  return {
    loadRuntimeRemotes,
    ready: () => shelf.shared.ready(shelf.loaders),
    isLoadedRemote: (id: string) => shelf.loaded.has(id),
    /** Whether `listed` holds what this host has loaded, and nothing else. */
    isUpToDate: (listed: readonly ModuleInfo[]) =>
      outdatedIn(shelf, listed).length === 0 &&
      remotesOf(listed).every(({ id }) => shelf.loaded.has(id)),
    isDevRemote: (id: string) => shelf.dev.has(id),
    forgetRemote: (id: string) => forget(shelf, id),
    dispose() {
      shelf.disposed = true;
      shelf.loaded.clear();
      shelf.dev.clear();
    },
  };
}
