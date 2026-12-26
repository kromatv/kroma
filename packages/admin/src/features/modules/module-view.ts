import type { StoreCatalog } from '@kromatv/client/modules';
import { type KnownModule, knownModules } from '#admin/features/modules/module-relations';
import type { AdminModule } from '#admin/shared/module-api/module-api';

/** What a module's page is drawn from: the module, every one known, by id, and
 *  the catalog they come from. */
export interface ModuleView {
  module: KnownModule;
  known: ReadonlyMap<string, KnownModule>;
  catalog: StoreCatalog | null;
}

/** The page of module `id`, or null while neither the server nor its catalog
 *  is known to hold it. */
export function moduleView(
  id: string,
  modules: readonly AdminModule[] | null,
  catalog: StoreCatalog | null,
): ModuleView | null {
  const known = knownModules(modules ?? [], catalog?.modules ?? []);
  const module = known.get(id);
  return module ? { module, known, catalog } : null;
}
