import type { KromaModule } from './module';
import type { Dependencies } from './types';

/** A `{ id: range }` dependency map as a flat list; `"*"` means no constraint. */
export function depEntries(deps?: Dependencies | null): { id: string; version?: string }[] {
  if (!deps) {
    return [];
  }
  return Object.entries(deps).map(([id, range]) => ({
    id,
    version: range && range !== '*' ? range : undefined,
  }));
}

type Registered = ReadonlyMap<string, KromaModule>;

function dependenciesOf(module: KromaModule, registered: Registered): Set<string> {
  const hard = depEntries(module.dependencies).map(({ id }) => id);
  const missing = hard.find((id) => !registered.has(id));
  if (missing !== undefined) {
    throw new Error(`module "${module.id}" depends on "${missing}", which is not registered`);
  }
  const optional = depEntries(module.optionalDependencies).map(({ id }) => id);
  return new Set([...hard, ...optional.filter((id) => registered.has(id))]);
}

/** Modules in initialization order (dependencies first). Throws on a missing
 *  hard dependency or a cycle; version ranges are the backend's business. */
export function dependencyOrder(registered: Registered): KromaModule[] {
  const waits = [...registered.values()].map((module) => ({
    module,
    on: dependenciesOf(module, registered),
  }));
  const ready = waits.filter(({ on }) => on.size === 0).map(({ module }) => module);
  // The for-of iterator keeps up with `ready.push` below, so newly unblocked
  // modules are visited in the same pass (Kahn's topological sort).
  for (const { id } of ready) {
    for (const { module, on } of waits) {
      if (on.delete(id) && on.size === 0) {
        ready.push(module);
      }
    }
  }
  const stuck = waits.filter(({ on }) => on.size > 0).map(({ module }) => module.id);
  if (stuck.length > 0) {
    throw new Error(`module dependency cycle among [${stuck.join(', ')}]`);
  }
  return ready;
}
