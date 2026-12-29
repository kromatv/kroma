import { modulesQuery } from '@kromatv/app';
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
import { useQuery } from '@tanstack/react-query';
import { type ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import { useModuleHost } from '#web/modules/host.hook';
import { watchHotModules } from '#web/modules/hot-swap';
import { ModuleCodeAtHand } from '#web/modules/module-code-at-hand.component';
import { useModuleRuntime, useModuleSet } from '#web/modules/module-set.hook';
import { useAuth } from '#web/shared/lib/providers/auth';

const NO_CONTRIBUTIONS: ModuleContributions = { nav: [], routes: [], panels: [] };

export function ModuleHostProvider({ children }: Readonly<{ children: ReactNode }>) {
  const { client } = useAuth();
  const runtime = useModuleRuntime();
  const { registry: moduleRegistry, remotes } = runtime;
  const [revision, setRevision] = useState(0);
  const onChange = useCallback(() => setRevision((r) => r + 1), []);
  const host = useModuleHost(revision, runtime);
  useEffect(
    () => watchHotModules(moduleRegistry, remotes.isDevRemote, onChange),
    [moduleRegistry, remotes, onChange],
  );

  // A bundled interface may have no server half installed.
  const { data: manifest } = useQuery({ ...modulesQuery(client), enabled: host != null });
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- revision re-reads the registry ids after an install/uninstall
  const disabledIds = useMemo(
    () => hiddenModuleIds(manifest, moduleRegistry.ids()),
    [manifest, revision, moduleRegistry],
  );

  // A new lazy component on each render would suspend for ever.
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- intentional re-run key; revision re-snapshots contributions after an install/uninstall
  const contrib = useMemo(
    () => (host ? moduleContributions(moduleRegistry) : NO_CONTRIBUTIONS),
    [host, revision, moduleRegistry],
  );

  const started = host !== null;
  const refresh = useModuleSet({ runtime, listed: manifest, started, onChange });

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
      <ModuleCodeAtHand ready={remotes.ready} />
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
  return all.filter((n) => (n.section ?? 'library') === section);
}

/** Registry owned by this host; absent in a shell that mounts no module host. */
export function useModuleRegistry(): ModuleRegistry | null {
  return useModuleHostState().registry;
}
