// A module is visible only when the server lists it and it is enabled. The base build lists none.

import type { ModuleRoute } from './registry';

export interface ModuleListing {
  id: string;
  enabled?: boolean;
}

/** Registered ids to hide. `manifest === undefined` means the backend list has
 *  not resolved yet: hide nothing extra, so the nav doesn't flash out and back
 *  in on first load. */
export function hiddenModuleIds(
  manifest: readonly ModuleListing[] | undefined,
  registeredIds: readonly string[],
): ReadonlySet<string> {
  if (!manifest) {
    return new Set<string>();
  }
  const active = new Set(manifest.filter((m) => m.enabled !== false).map((m) => m.id));
  return new Set(registeredIds.filter((id) => !active.has(id)));
}

export type ModuleRouteMatch =
  | { kind: 'page'; route: ModuleRoute }
  | { kind: 'disabled' }
  | { kind: 'unknown' };

/** Who answers for `path`: a visible module's page, a hidden module's page, or
 *  no registered module at all. */
export function moduleRouteAt(
  routes: readonly ModuleRoute[],
  hiddenIds: ReadonlySet<string>,
  path: string,
): ModuleRouteMatch {
  const owners = routes.filter((r) => r.path === path);
  const visible = owners.find((r) => !hiddenIds.has(r.moduleId));
  if (visible) {
    return { kind: 'page', route: visible };
  }
  return owners.length > 0 ? { kind: 'disabled' } : { kind: 'unknown' };
}
