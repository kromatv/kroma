import { ModuleEntry } from '#site/catalog';
import { type ListedModule, listedModules } from '#site/lib/listed-module';

/** A module of the store under `id`, with whatever `over` says of it. */
export function listed(id: string, over: Record<string, unknown> = {}): ListedModule {
  const entry = ModuleEntry.parse({ id, name: id, version: '1.0.0', ...over });
  const [module] = listedModules([entry]);
  if (!module) {
    throw new Error(`no module ${id}`);
  }
  return module;
}
