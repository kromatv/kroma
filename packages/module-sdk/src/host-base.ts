import type { KromaClient } from '@kromatv/client';
import type { TVars } from '@kromatv/i18n';
import type { EventBus } from './bus';
import type { HostAuth, HostBase } from './host';
import type { ModuleManifest } from './types';

/** What a shell knows at the moment a module asks: its client, the signed-in
 *  account, its translator and locale, and how it follows a path. */
export interface HostSource {
  client: Pick<KromaClient, 'baseUrl' | 'authHeaders'>;
  user: { id: string; permissions?: readonly string[] } | null;
  t: (key: string, vars?: TVars) => string;
  locale: string;
  navigate: (to: string) => void;
}

async function apiGet<T>(client: HostSource['client'], path: string): Promise<T> {
  const res = await fetch(`${client.baseUrl}/api${path}`, { headers: client.authHeaders() });
  if (!res.ok) {
    throw new Error(`GET /api${path} failed (${res.status})`);
  }
  const body: T = await res.json();
  return body;
}

function textVars(vars?: Record<string, unknown>): TVars | undefined {
  if (!vars) {
    return undefined;
  }
  return Object.fromEntries(
    Object.entries(vars).filter(
      (entry): entry is [string, string | number] =>
        typeof entry[1] === 'string' || typeof entry[1] === 'number',
    ),
  );
}

function hostAuth(read: () => HostSource): HostAuth {
  return {
    get userId() {
      return read().user?.id ?? null;
    },
    can: (capability) => read().user?.permissions?.includes(capability) ?? false,
  };
}

/** The host a shell hands its module registry, reading `read()` on every call,
 *  so a module sees the current account, locale and translator rather than the
 *  ones of the moment the host was built. */
export function createHostBase(read: () => HostSource, bus: EventBus): HostBase {
  return {
    api: {
      get: <T>(path: string) => apiGet<T>(read().client, path),
      listModules: () => apiGet<ModuleManifest[]>(read().client, '/modules'),
    },
    auth: hostAuth(read),
    i18n: {
      t: (key, vars) => read().t(key, textVars(vars)),
      get locale() {
        return read().locale;
      },
    },
    nav: { navigate: (to) => read().navigate(to) },
    bus,
  };
}
