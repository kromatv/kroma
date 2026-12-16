import {
  type ModuleContributions,
  type ModuleHostState,
  ModuleHostStateProvider,
  type ModuleNav,
  type ModuleRegistry,
  moduleContributions,
  hiddenModuleIds,
  ModuleSharedProvider,
  useModuleHostState,
  useVisibleModuleNav,
} from '@kromatv/module-sdk';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import { useModuleHost } from '#web/modules/host.hook';
import { watchHotModules } from '#web/modules/hot-swap';
import { createModuleRuntime } from '#web/modules/registry';
import { modulesQuery } from '#web/modules/remotes';
import { useAuth } from '#web/shared/lib/providers/auth';

const NO_CONTRIBUTIONS: ModuleContributions = { nav: [], routes: [], panels: [] };

export function ModuleHostProvider({ children }: Readonly<{ children: ReactNode }>) {
  const { client } = useAuth();
  const queryClient = useQueryClient();
  const [runtime] = useState(() =>
    createModuleRuntime(() => queryClient.fetchQuery(modulesQuery(client))),
  );
  const { registry: moduleRegistry, remotes, listModules } = runtime;
  const [revision, setRevision] = useState(0);
  const host = useModuleHost(revision, runtime);
  useEffect(
    () => watchHotModules(moduleRegistry, remotes.isDevRemote, () => setRevision((r) => r + 1)),
    [moduleRegistry, remotes],
  );

  // A module is visible only when the backend lists it AND it is enabled: a
  // compile-time-bundled UI may have no installed backend at all. The same
  // cache entry the runtime read the remotes from, so the list is fetched once.
  const { data: manifest } = useQuery({ ...modulesQuery(client), enabled: host != null });
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- revision re-reads the registry ids after an install/uninstall
  const disabledIds = useMemo(
    () => hiddenModuleIds(manifest, moduleRegistry.ids()),
    [manifest, revision, moduleRegistry],
  );

  // The arrays hold stable lazy component refs, so panels don't retry into a
  // Suspense loop under the compiler.
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- intentional re-run key; revision re-snapshots contributions after an install/uninstall
  const contrib = useMemo(
    () => (host ? moduleContributions(moduleRegistry) : NO_CONTRIBUTIONS),
    [host, revision, moduleRegistry],
  );

  const refresh = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: ['modules'] });
    await remotes.loadRuntimeRemotes(moduleRegistry);
    try {
      const listed = host ? await listModules() : [];
      const present = new Set<string>(listed.map((m) => m.id));
      for (const id of moduleRegistry.ids()) {
        if (!present.has(id) && remotes.isLoadedRemote(id)) {
          moduleRegistry.unregister(id);
          remotes.forgetRemote(id);
        }
      }
    } catch (e) {
      console.warn('[modules] refresh reconcile failed', e);
    }
    await queryClient.invalidateQueries({ queryKey: ['admin', 'modules'] });
    setRevision((r) => r + 1);
  }, [host, queryClient, moduleRegistry, remotes, listModules]);

  const value = useMemo<ModuleHostState>(
    () => ({
      registry: moduleRegistry,
      host,
      nav: contrib.nav,
      routes: contrib.routes,
      panels: contrib.panels,
      disabledIds,
      refresh,
    }),
    [host, contrib, disabledIds, refresh, moduleRegistry],
  );
  return (
    <ModuleHostStateProvider value={value}>
      <ModuleSharedProvider ready={remotes.ready}>{children}</ModuleSharedProvider>
    </ModuleHostStateProvider>
  );
}

/** Soft-reload the module set after an install/uninstall, without a page reload. */
export function useRefreshModules(): () => Promise<void> {
  return useModuleHostState().refresh;
}

/** Every nav entry the current account may see (enabled module + met `requires`
 *  capability). A `label` with no matching catalog key passes through as-is. */
export function useModuleNavAll(): ModuleNav[] {
  return useVisibleModuleNav(useAuth().user);
}

/** Nav entries for one nav-group id; an entry without a `section` counts as "library". */
export function useModuleNav(section: string): ModuleNav[] {
  const all = useModuleNavAll();
  return useMemo(() => all.filter((n) => (n.section ?? 'library') === section), [all, section]);
}

/** Registry owned by this host; absent in a shell that mounts no module host. */
export function useModuleRegistry(): ModuleRegistry | null {
  return useModuleHostState().registry;
}
