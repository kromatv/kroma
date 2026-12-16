import type { StoreCatalog, StoreModule } from '@kromatv/client/modules';
import type { AdminModule } from '#admin/shared/module-api/module-api';
import type { PermissionSource } from '#admin/shared/module-permissions/module-permissions';
import { declaredSource } from '#admin/shared/module-permissions/module-permissions-declared';
import {
  fromOfficialRegistry,
  installedSource,
} from '#admin/shared/module-permissions/module-permissions-sources';

interface Known {
  installed: AdminModule | undefined;
  entry: StoreModule | undefined;
  catalog: StoreCatalog | null;
}

function offeredSource(entry: StoreModule | undefined, catalog: StoreCatalog | null) {
  if (!entry || entry.library || !catalog) {
    return undefined;
  }
  return declaredSource({ ...entry, official: fromOfficialRegistry(catalog, entry) });
}

/** What a module's page says the module may do: what the server holds grants
 *  it, or what the catalog says it would ask for. Null for a module the server
 *  holds that says nothing, undefined where there is nothing to say: a library,
 *  which runs inside another module, or a catalog row not loaded yet. */
export function permissionSourceOf({
  installed,
  entry,
  catalog,
}: Known): PermissionSource | null | undefined {
  if (!installed) {
    return offeredSource(entry, catalog);
  }
  return installed.hasSidecar ? installedSource(installed) : undefined;
}
