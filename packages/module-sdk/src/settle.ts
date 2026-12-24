import { depEntries } from './dependency-order';
import type { KromaModule } from './module';
import type { ModuleRegistry } from './registry';

/** Hears each module `settleModules` lets go of, and why. */
export type ModuleDropped = (id: string, why: string) => void;

function unmet(registry: ModuleRegistry, module: KromaModule): string | null {
  return depEntries(module.dependencies).find(({ id }) => !registry.has(id))?.id ?? null;
}

function dropUnmet(
  registry: ModuleRegistry,
  added: readonly KromaModule[],
  dropped: ModuleDropped,
): KromaModule[] {
  const kept = new Set(added);
  let changed = true;
  while (changed) {
    changed = false;
    for (const module of kept) {
      const missing = unmet(registry, module);
      if (missing !== null) {
        registry.unregister(module.id);
        dropped(module.id, `depends on "${missing}", which is not installed`);
        kept.delete(module);
        changed = true;
      }
    }
  }
  return [...kept];
}

function orderedOrDropped(
  registry: ModuleRegistry,
  kept: readonly KromaModule[],
  dropped: ModuleDropped,
): string[] {
  try {
    registry.order();
  } catch (error) {
    const why = `dependency cycle (${error instanceof Error ? error.message : String(error)})`;
    for (const module of kept) {
      registry.unregister(module.id);
      dropped(module.id, why);
    }
    return [];
  }
  return kept.map((module) => module.id);
}

/** Registers what loaded, then unregisters whatever cannot resolve: a module
 *  whose hard dependency is absent (and, in turn, anything that needed it), or
 *  the whole batch on a cycle. Judged as a set, so the order the modules
 *  arrived in cannot decide which survive. Returns the ids kept. */
export function settleModules(
  registry: ModuleRegistry,
  fresh: readonly KromaModule[],
  dropped: ModuleDropped,
): string[] {
  const added = fresh.filter((module) => !registry.has(module.id));
  for (const module of added) {
    registry.register(module);
  }
  return orderedOrDropped(registry, dropUnmet(registry, added, dropped), dropped);
}
