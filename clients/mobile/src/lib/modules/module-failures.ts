import { createContext, useContext } from 'react';

/** Why each module whose frontend the app could not load failed, by id. */
export const ModuleFailures = createContext<ReadonlyMap<string, string>>(new Map());

/** Why the app could not load this module's frontend, or null when it did or
 *  has nothing to load. */
export function useModuleFailure(moduleId: string): string | null {
  return useContext(ModuleFailures).get(moduleId) ?? null;
}
