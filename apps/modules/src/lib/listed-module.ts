import { moduleTint, tintRamp } from '@kromatv/core';
import type { ModuleEntry } from '#site/catalog';
import { withIconUrls } from '#site/lib/icon';

/** A module as the pages show it: the catalog's row in the one language the
 *  site speaks, its icon an address, and the gradient its icon is painted with. */
export interface ListedModule extends Omit<ModuleEntry, 'translations'> {
  ramp: string;
}

function listedModule(entry: ModuleEntry, icon: string | null | undefined): ListedModule {
  const { translations: _translations, ...said } = entry;
  return { ...said, icon, ramp: tintRamp(moduleTint(entry.icon)) };
}

/** The rows of the catalog as the pages show them. */
export function listedModules(modules: readonly ModuleEntry[]): ListedModule[] {
  const drawn = withIconUrls(modules);
  return modules.map((entry, at) => listedModule(entry, drawn[at]?.icon));
}
