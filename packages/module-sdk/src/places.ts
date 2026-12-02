import type { ModuleInfo } from '@kromatv/client/modules';

const UNRANKED = Number.MAX_SAFE_INTEGER;

/** `entries` of `place` as the admin arranged it: less those of a module
 *  hidden there, the ones of the modules they ordered first, in that order,
 *  then the rest as they came. A module `modules` does not list keeps its
 *  place. */
export function arrangedIn<T extends { moduleId: string }>(
  place: string,
  entries: readonly T[],
  modules: readonly Pick<ModuleInfo, 'id' | 'places'>[],
): T[] {
  const placings = new Map(modules.map((module) => [String(module.id), module.places?.[place]]));
  const rank = (entry: T) => placings.get(entry.moduleId)?.rank ?? UNRANKED;
  return entries
    .filter((entry) => placings.get(entry.moduleId)?.hidden !== true)
    .sort((a, b) => rank(a) - rank(b));
}
