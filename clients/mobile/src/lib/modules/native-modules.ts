import type { ModuleInfo } from '@kromatv/client/modules';
import { addCatalogs } from '@kromatv/core';
import {
  createEventBus,
  type KromaModule,
  ModuleRegistry,
  NATIVE_ENTRY,
  nativeEntryUrl,
  settleModules,
} from '@kromatv/module-sdk';
import { evaluateNative } from './evaluate-native';

/** Where a native module host reads from: the server's module list, each
 *  bundle's script by its address, the server's address, and the shared
 *  modules a script reads. */
export interface NativeSource {
  listModules: () => Promise<readonly ModuleInfo[]>;
  fetchSource: (url: string) => Promise<string>;
  baseUrl: string;
  shared: Readonly<Record<string, unknown>>;
}

interface NativeEntry {
  id: string;
  url: string;
}

type Outcome = { id: string; module: KromaModule } | { id: string; error: string };

const evaluated = new Map<string, KromaModule>();

/** The enabled modules of `listed` whose bundle carries a native script, with
 *  the address the server serves it at. */
export function nativeEntries(listed: readonly ModuleInfo[], baseUrl: string): NativeEntry[] {
  return listed.flatMap(({ id, enabled, frontend }) =>
    enabled !== false && frontend?.native
      ? [{ id, url: nativeEntryUrl(baseUrl, id, frontend.revision) }]
      : [],
  );
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

async function evaluateEntry(entry: NativeEntry, source: NativeSource): Promise<KromaModule> {
  const held = evaluated.get(entry.url);
  if (held) {
    return held;
  }
  const module = evaluateNative(await source.fetchSource(entry.url), source.shared);
  if (module.id !== entry.id) {
    throw new Error(`${NATIVE_ENTRY} exports the module "${module.id}", not "${entry.id}"`);
  }
  evaluated.set(entry.url, module);
  return module;
}

function outcomeOf(entry: NativeEntry, source: NativeSource): Promise<Outcome> {
  return evaluateEntry(entry, source).then(
    (module) => ({ id: entry.id, module }),
    (error: unknown) => ({ id: entry.id, error: messageOf(error) }),
  );
}

interface NativeState {
  registry: ModuleRegistry;
  failures: Map<string, string>;
  held: Map<string, string>;
  generation: number;
  queue: Promise<void>;
}

function release(state: NativeState, wanted: readonly NativeEntry[]): void {
  const urls = new Map(wanted.map((entry) => [entry.id, entry.url]));
  for (const [id, url] of state.held) {
    if (urls.get(id) !== url) {
      state.registry.unregister(id);
      state.held.delete(id);
    }
  }
}

function adopt(
  state: NativeState,
  entries: readonly NativeEntry[],
  outcomes: readonly Outcome[],
): void {
  const loaded = outcomes.flatMap((outcome) => ('module' in outcome ? [outcome.module] : []));
  for (const outcome of outcomes) {
    if ('error' in outcome) {
      state.failures.set(outcome.id, outcome.error);
    }
  }
  const kept = new Set(
    settleModules(state.registry, loaded, (id, why) => state.failures.set(id, why)),
  );
  for (const entry of entries.filter(({ id }) => kept.has(id))) {
    state.held.set(entry.id, entry.url);
  }
}

async function reload(state: NativeState, source: NativeSource, started: number): Promise<void> {
  const entries = nativeEntries(await source.listModules(), source.baseUrl);
  release(state, entries);
  state.failures.clear();
  const fresh = entries.filter(({ id }) => !state.held.has(id));
  const outcomes = await Promise.all(fresh.map((entry) => outcomeOf(entry, source)));
  if (started === state.generation) {
    adopt(state, fresh, outcomes);
  }
}

/** One registry of native module frontends and what became of each: loaded
 *  and registered, or failed with the reason kept by module id. A script is
 *  evaluated once per address, and the address carries the bundle's revision,
 *  so a module that has not changed is not evaluated again. `load` brings the
 *  registry in line with the server's list, one call after the other, and a
 *  list that cannot be read leaves it as it was. `dispose` unregisters every
 *  module and drops what a load still in flight brings back; a later `load`
 *  starts over. */
export function createNativeModules(source: NativeSource) {
  const state: NativeState = {
    registry: new ModuleRegistry(addCatalogs),
    failures: new Map(),
    held: new Map(),
    generation: 0,
    queue: Promise.resolve(),
  };
  return {
    registry: state.registry,
    bus: createEventBus(),
    failures: state.failures,
    load: (): Promise<void> => {
      const started = state.generation;
      state.queue = state.queue.then(() => reload(state, source, started)).catch(() => undefined);
      return state.queue;
    },
    dispose: (): void => {
      state.generation += 1;
      release(state, []);
      state.failures.clear();
    },
  };
}

/** A runtime made by `createNativeModules`. */
export type NativeModules = ReturnType<typeof createNativeModules>;
