// Builds a `KromaModule` from a module's `module.json` plus a list of pages.

import type { ComponentType } from 'react';
import type { KromaHost } from './host';
import type {
  AnySlotContribution,
  KromaModule,
  ModuleComponentProps,
  NavItem,
  SettingsPanel,
  SlotComponents,
  SlotsFilling,
} from './module';
import { pageHref } from './page-href';
import type { ModuleRegister } from './scope';
import type { Dependencies } from './types';

/** One page a module contributes: a route, plus nav metadata when it should show
 *  in a sidebar. Omit `nav` for deep links and detail pages. */
export interface ModulePage {
  path: string;
  component: ComponentType<ModuleComponentProps>;
  nav?: Omit<NavItem, 'to'> & { section: string };
}

export interface ModuleManifestInput {
  id: string;
  version: string;
  dependencies?: Dependencies;
  optionalDependencies?: Dependencies;
}

/** The slots a module fills: exactly the panel slots its `ui` lists once the
 *  kroma CLI has declared them, and any before that. */
export type DefinedSlots = ModuleRegister extends { slots: infer Declared extends object }
  ? SlotsFilling<keyof Declared>
  : SlotComponents | readonly AnySlotContribution[];

export interface DefineModuleOptions<Exports = unknown> {
  manifest?: ModuleManifestInput;
  locales?: Record<string, Record<string, string>>;
  pages?: ModulePage[];
  settingsPanels?: SettingsPanel[];
  slots?: DefinedSlots;
  exports?: (host: KromaHost) => Exports;
  setup?: (host: KromaHost) => void | Promise<void>;
  dependencies?: Dependencies;
  optionalDependencies?: Dependencies;
}

function manifestOf(
  first: ModuleManifestInput | DefineModuleOptions,
  options: DefineModuleOptions,
): ModuleManifestInput | undefined {
  if (first === options) {
    return options.manifest;
  }
  return 'id' in first ? first : undefined;
}

function navItemsOf(pages: readonly ModulePage[]): NavItem[] {
  return pages.flatMap(({ nav, path }) =>
    nav ? [{ ...nav, to: pageHref(nav.section, path) }] : [],
  );
}

function unlessEmpty<Entry>(list: Entry[]): Entry[] | undefined {
  return list.length > 0 ? list : undefined;
}

/** Build a `KromaModule` from its manifest + pages. `defineModule({ pages })` has
 *  the manifest and locales injected by the `@kromatv/module-sdk/vite` plugin;
 *  `defineModule(manifest, { pages })` is the explicit form for when it is off. */
export function defineModule<Exports = unknown>(
  manifestOrOptions: ModuleManifestInput | DefineModuleOptions<Exports>,
  maybeOptions?: DefineModuleOptions<Exports>,
): KromaModule<Exports> {
  const options: DefineModuleOptions<Exports> = maybeOptions ?? manifestOrOptions;
  const manifest = manifestOf(manifestOrOptions, options);
  if (!manifest) {
    throw new Error(
      'defineModule: no manifest. Pass it as the first argument, or enable the ' +
        '@kromatv/module-sdk/vite plugin, which injects the manifest + locales by convention.',
    );
  }
  const pages = options.pages ?? [];
  return {
    id: manifest.id,
    version: manifest.version,
    dependencies: options.dependencies ?? manifest.dependencies,
    optionalDependencies: options.optionalDependencies ?? manifest.optionalDependencies,
    routes: unlessEmpty(pages.map(({ path, component }) => ({ path, component }))),
    navItems: unlessEmpty(navItemsOf(pages)),
    settingsPanels: options.settingsPanels,
    slots: options.slots,
    locales: normalizeLocales(options.locales),
    exports: options.exports,
    setup: options.setup,
  };
}

function normalizeLocales(
  locales: DefineModuleOptions['locales'],
): Record<string, Record<string, string>> | undefined {
  if (!locales) {
    return undefined;
  }
  const out: Record<string, Record<string, string>> = {};
  for (const [key, catalog] of Object.entries(locales)) {
    const code = key.replace(/^.*\//, '').replace(/\.json$/, '');
    out[code] = catalog;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}
