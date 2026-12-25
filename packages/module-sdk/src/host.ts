// All a module gets at setup, so it never imports from the app.

import type { EventBus } from './bus';
import type { ModuleApiRegistry } from './contracts';
import type { ModuleManifest } from './types';

/** The slice of the server API the host grants modules. The web host adapts its
 *  concrete `KromaClient` to this; a module never depends on the client package. */
export interface HostApi {
  get<T>(path: string): Promise<T>;
  listModules(): Promise<ModuleManifest[]>;
}

export interface HostAuth {
  readonly userId: string | null;
  can(capability: string): boolean;
}

export interface HostI18n {
  t(key: string, vars?: Record<string, unknown>): string;
  readonly locale: string;
}

export interface HostNav {
  navigate(to: string): void;
}

/** Everything a module receives at setup. */
export interface KromaHost {
  api: HostApi;
  auth: HostAuth;
  i18n: HostI18n;
  nav: HostNav;
  bus: EventBus;
  // Only for a module named in `dependencies`, which is set up first.
  getModuleApi: <K extends keyof ModuleApiRegistry>(id: K) => ModuleApiRegistry[K] | undefined;
}

/** What the host provides to the registry; `getModuleApi` is wired by the
 *  registry itself, so the caller supplies everything except that. */
export type HostBase = Omit<KromaHost, 'getModuleApi'>;
