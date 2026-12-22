import { join } from 'node:path';
import type { Catalog } from '../bundle/catalog';
import { isModuleSet, moduleDirs, openProject } from '../project';

export interface Sourced {
  /** What is left to compare a run against. */
  catalog: Catalog;
  /** The ids that left with their source, sorted as the catalog lists them. */
  withdrawn: string[];
}

/** The published catalog without the modules this repository deleted: `modules/`
 *  holds the source of every module it still offers. Where there is no `modules/`
 *  directory, nothing says a module is gone, so the catalog comes back whole. */
export function withoutDeleted(published: Catalog, cwd: string): Sourced {
  if (!isModuleSet(cwd)) {
    return { catalog: published, withdrawn: [] };
  }
  const kept = new Set(moduleDirs(join(cwd, 'modules')).map((dir) => openProject(dir).manifest.id));
  const modules = published.modules ?? [];
  return {
    catalog: { ...published, modules: modules.filter((entry) => kept.has(entry.id)) },
    withdrawn: modules.filter((entry) => !kept.has(entry.id)).map((entry) => entry.id),
  };
}
