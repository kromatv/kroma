// Data-driven engine add-flows for the admin console. `GET /api/modules`
// reports each module's enabled flag and the points it answers; a contribution
// carries an add-form schema (`fields`) or a custom `flow` (e.g. the Cardigann
// definition picker). A host page lists one add-flow per enabled contributor to
// its point and obtains the add function through useAddEngine().

import type { EngineContribution, ModuleInfo } from '@kromatv/client/modules';
import { useQuery } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';
import { arrangedIn } from '../places';
import type { ModuleSlotEntry } from '../registry';
import { useAdminHost } from './context';

/** A contribution the add-picker can offer: it names the instance an added row
 * stores, and it has either a field form or a custom flow. */
export type EngineChoice = EngineContribution & { id: string };

function hasAddFlow(c: EngineContribution): c is EngineChoice {
  return c.id != null && (c.flow != null || (c.fields?.length ?? 0) > 0);
}

/** The modules installed on the server. Keyed on `['modules']`, the module
 * host's own `GET /api/modules` query, so it opens no second cache entry and
 * the host's enable/disable invalidation keeps it live. */
export function useModules(): ModuleInfo[] {
  const { client } = useAdminHost();
  const { data } = useQuery({
    queryKey: ['modules'],
    queryFn: () => client.modules.list(),
    staleTime: 30_000,
  });
  return data ?? [];
}

/** The enabled contributors to `point` that expose an add-flow. A disabled
 * module contributes nothing, so its add-flow disappears from the page. */
export function useEnabledEngines(point: string): EngineChoice[] {
  const modules = useModules();
  return useMemo(
    () =>
      modules
        .filter((m) => m.enabled !== false)
        .flatMap((m) => (m.contributes ?? []).filter((c) => c.point === point))
        .filter(hasAddFlow),
    [modules, point],
  );
}

/** Whether each module is enabled, as a predicate. For a caller checking a
 * VARIABLE number of modules, where one `useModuleEnabled` per id would be a
 * hook in a loop. Unknown ids answer true, matching {@link useModuleEnabled}. */
export function useModuleEnabledCheck(): (id: string) => boolean {
  const modules = useModules();
  return useMemo(() => {
    const off = new Set<string>(modules.filter((m) => m.enabled === false).map((m) => m.id));
    return (id: string) => !off.has(id);
  }, [modules]);
}

/** What the admin set for `place`, as a function that arranges its entries:
 * see {@link arrangedIn}. Nothing changes while the module list loads. */
export function usePlaceArrangement(
  place: string,
): (entries: readonly ModuleSlotEntry[]) => ModuleSlotEntry[] {
  const modules = useModules();
  return useCallback(
    (entries: readonly ModuleSlotEntry[]) => arrangedIn(place, entries, modules),
    [modules, place],
  );
}

/** Whether module `id` is enabled. Defaults to true while loading / when unknown,
 * so nothing flickers off before the module list resolves. */
export function useModuleEnabled(id: string): boolean {
  const modules = useModules();
  return useMemo(() => {
    const mod = modules.find((m) => m.id === id);
    return mod ? mod.enabled !== false : true;
  }, [modules, id]);
}
