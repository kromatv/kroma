// The frontend module contract: a `@kromatv/module-<id>` package exports one
// `KromaModule`, whose `id` must match its backend crate's module id.

import type { RequestId } from '@kromatv/client/requests';
import type { ComponentType } from 'react';
import type { KromaHost } from './host';
import type { Dependencies } from './types';

export interface NavItem {
  to: string;
  label: string;
  icon?: string;
  section?: string;
  requires?: string;
}

export interface ModuleComponentProps {
  host: KromaHost;
}

/** A route registered under the host's module mount point. */
export interface RouteDef {
  path: string;
  // Wrap in `React.lazy` so each module is its own chunk.
  component: ComponentType<ModuleComponentProps>;
}

export interface SettingsPanel {
  id: string;
  label: string;
  component: ComponentType<ModuleComponentProps>;
}

/**
 * A place a CORE page opens for modules to fill, in the list form a bundle
 * built before {@link SlotComponents} still hands the host.
 *
 * The core cannot import a module -- it does not know which are installed, and
 * a page that named one would break the moment it was disabled. So the page
 * renders a named slot and passes it props; a module answers the name. The name
 * is the contract between them, and its props are declared in {@link SlotProps}.
 */
export interface SlotContribution<Name extends SlotName = SlotName> {
  slot: Name;
  component: ComponentType<SlotProps[Name]>;
}

/**
 * Every slot a page opens, and what it hands whoever fills it.
 *
 * Declared here so both sides typecheck against one definition: a core page
 * cannot pass props no module expects, and a module cannot claim a slot that
 * does not exist. Adding a core slot is a change to this map and to
 * `CORE_SLOTS` in `@kromatv/registry`, which a type test keeps in step with it.
 * A slot a module opens, `<its id>/<name>`, is added to it by the `slots.d.ts`
 * kroma writes into each module that opens or fills it, from the definer's
 * contract.
 */
export interface SlotProps {
  /** The acquisition half of the admin request page: search for releases of
   *  this request and grab one. Everything about indexers, releases and
   *  downloads lives behind it. */
  'requests.detail': {
    requestId: RequestId;
    kind: 'movie' | 'show';
    title: string;
    canGrab: boolean;
  };
  /** Beside one episode row of the request page's catalogue: how far along the
   *  download of that episode is, if anything is downloading it. */
  'requests.episode.progress': { requestId: RequestId; season: number; episode: number };
  /** The acquisition half of the admin page of one title: which quality profile
   *  judges it, how its files measure up, and a search for a better copy.
   *  `monitored` is false for a library title nobody monitors yet. */
  'monitoring.detail': {
    kind: 'movie' | 'show';
    tmdbId: number;
    title: string;
    monitored: boolean;
  };
  /** The library page's « À améliorer » tab: titles that hold a copy the
   *  server would still replace. The tab shows only when a module registers
   *  for it. */
  'library.upgrades': Record<never, never>;
  /** The search actions for one title, one season or one episode, wherever a
   *  core page lists them: an automatic search and a hand-picked one. `season`
   *  and `episode` narrow the search; both null searches the whole title.
   *  `compact` asks for icon buttons that fit a table row. */
  'monitoring.search': {
    kind: 'movie' | 'show';
    tmdbId: number;
    title: string;
    season: number | null;
    episode: number | null;
    compact: boolean;
  };
}

export type SlotName = keyof SlotProps;

/** A contribution to SOME slot, each element matched to its own slot's props.
 *  `SlotContribution` alone would default to the union of every slot's props and
 *  demand a component that accepts all of them at once. */
export type AnySlotContribution = { [Name in SlotName]: SlotContribution<Name> }[SlotName];

/** The component a module fills each slot with, by slot name, each typed by
 *  that slot's props. */
export type SlotComponents = { [Name in SlotName]?: ComponentType<SlotProps[Name]> };

/** The components for exactly the slots `Declared` names, which is what
 *  `defineModule` takes once the kroma CLI has declared a module's `ui`. */
export type SlotsFilling<Declared extends PropertyKey> = {
  [Name in Extract<Declared, SlotName>]: ComponentType<SlotProps[Name]>;
};

export interface KromaModule<Exports = unknown> {
  id: string;
  version: string;
  // Version ranges are enforced on the backend; the frontend uses the id for
  // setup ordering.
  dependencies?: Dependencies;
  optionalDependencies?: Dependencies;
  routes?: RouteDef[];
  navItems?: NavItem[];
  settingsPanels?: SettingsPanel[];
  // What this module contributes to the core pages that opened a slot for it. A
  // bundle built before the map hands a list, which the registry reads the same.
  slots?: SlotComponents | readonly AnySlotContribution[];
  // Keyed by locale code then message key. Resolved before the core catalogs,
  // so a module ships translations without touching the app's typed key union.
  locales?: Record<string, Record<string, string>>;
  // Reached by other modules via `host.getModuleApi(id)`; computed once at
  // start, in dependency order.
  exports?: (host: KromaHost) => Exports;
  setup?: (host: KromaHost) => void | Promise<void>;
}
