import type { StoreCatalog } from '@kromatv/client/modules';
import type { AdminModule } from '#admin/shared/module-api/module-api';

/** A module installed from a registry that no registry of this server lists any
 *  more. Never true while one of them did not answer: it may still list it. */
export function isWithdrawn(m: AdminModule | undefined, catalog: StoreCatalog | null): boolean {
  if (m?.origin?.kind !== 'registry' || !catalog?.modules.length) {
    return false;
  }
  return (
    catalog.registries.every((registry) => !registry.error) &&
    !catalog.modules.some((entry) => entry.id === m.id)
  );
}
