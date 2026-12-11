import { useScopedT } from '@kromatv/ui';
import { createContext, useContext, useMemo } from 'react';
import type { KromaHost } from './host';
import { type ModuleRouteMatch, moduleRouteAt } from './module-gating';
import type { ModuleNav, ModulePanel, ModuleRegistry, ModuleRoute } from './registry';

/** What a registry's modules add to a shell: nav entries, pages and settings
 *  panels. */
export interface ModuleContributions {
  nav: ModuleNav[];
  routes: ModuleRoute[];
  panels: ModulePanel[];
}

/** What a shell's module host hands every module surface below it. */
export interface ModuleHostState extends ModuleContributions {
  registry: ModuleRegistry | null;
  host: KromaHost | null;
  disabledIds: ReadonlySet<string>;
  refresh: () => Promise<void>;
}

/** Who a nav entry's `requires` is checked against. */
export interface ModuleViewer {
  permissions?: readonly string[];
}

const NOTHING: ModuleContributions = { nav: [], routes: [], panels: [] };

/** A shell with no module host: nothing registered, nothing to refresh. */
export const NO_MODULE_HOST: ModuleHostState = {
  ...NOTHING,
  registry: null,
  host: null,
  disabledIds: new Set(),
  refresh: () => Promise.resolve(),
};

const ModuleHostContext = createContext<ModuleHostState>(NO_MODULE_HOST);

/** Hands the shell's module host state to every hook below it. */
export const ModuleHostStateProvider = ModuleHostContext.Provider;

/** The module host state of the nearest provider, or {@link NO_MODULE_HOST}. */
export function useModuleHostState(): ModuleHostState {
  return useContext(ModuleHostContext);
}

/** Everything `registry` contributes, or nothing when its graph does not
 *  resolve, so one broken module cannot take the shell down. */
export function moduleContributions(registry: ModuleRegistry): ModuleContributions {
  try {
    return {
      nav: registry.navItems(),
      routes: registry.routes(),
      panels: registry.settingsPanels(),
    };
  } catch {
    return NOTHING;
  }
}

/** The wired module host, or null until modules finish starting. */
export function useModuleHostValue(): KromaHost | null {
  return useContext(ModuleHostContext).host;
}

/** What is mounted at `path`: an enabled module's page, a page whose module is
 *  turned off, or nothing any registered module claims. */
export function useModuleRouteMatch(path: string): ModuleRouteMatch {
  const { routes, disabledIds } = useContext(ModuleHostContext);
  return useMemo(() => moduleRouteAt(routes, disabledIds, path), [routes, disabledIds, path]);
}

/** The settings panels one module registers, and the host to hand them. */
export function useModuleSettingsPanels(moduleId: string): {
  host: KromaHost | null;
  panels: ModulePanel[];
} {
  const { host, panels } = useContext(ModuleHostContext);
  const forModule = useMemo(
    () => panels.filter((p) => p.moduleId === moduleId),
    [panels, moduleId],
  );
  return { host, panels: forModule };
}

function shownTo(entry: ModuleNav, hidden: ReadonlySet<string>, viewer: ModuleViewer | null) {
  if (hidden.has(entry.moduleId)) {
    return false;
  }
  return !entry.requires || (viewer?.permissions?.includes(entry.requires) ?? false);
}

function labelled(entry: ModuleNav, t: (key: string) => string): ModuleNav {
  return { ...entry, label: t(entry.label) };
}

/** Every nav entry `viewer` may see (enabled module, met `requires`), its
 *  label read from the module's own catalog. A label with no matching key
 *  passes through as it is. */
export function useVisibleModuleNav(viewer: ModuleViewer | null): ModuleNav[] {
  const { nav, disabledIds } = useContext(ModuleHostContext);
  const tOf = useScopedT();
  return useMemo(
    () =>
      nav
        .filter((entry) => shownTo(entry, disabledIds, viewer))
        .map((entry) => labelled(entry, tOf(entry.moduleId))),
    [nav, disabledIds, viewer, tOf],
  );
}
