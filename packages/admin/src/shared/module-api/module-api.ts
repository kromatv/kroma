// Shared fetch layer for the admin module endpoints (/api/admin/modules* and
// /api/admin/store/*), so the bearer + base-URL plumbing lives in one place.
// Store responses cross a trust boundary and are parsed with the zod wire
// schemas from @kromatv/client/modules.

import { ApiErrorBody, KromaApiError, type KromaClient } from '@kromatv/client';
import {
  StoreBundleInspection,
  ModuleEnabledResult,
  ModuleRestartResult,
  StoreCatalog,
  StoreInstallReport,
  type StoreModule,
  StorePlan,
  StoreRegistryPreview,
  StoreUninstallConflict,
  StoreUpdateResult,
} from '@kromatv/client/modules';
import type { ModuleManifest } from '@kromatv/module-sdk';

/** A module as `GET /api/admin/modules` returns it: the manifest plus its
 *  runtime admin state. */
export interface AdminModule extends ModuleManifest {
  enabled: boolean;
  removable: boolean;
  /** Where the module came from. Absent for a compile-time module. */
  origin?: ModuleOrigin;
  /** The supervisor is running this module right now. */
  running: boolean;
  /** This module ships code to run at all. `false` for a library module, whose
   *  code is co-linked into another module: it is never running, and showing
   *  it as stopped would be a false alarm. */
  hasSidecar: boolean;
  /** Points this module needs that no enabled module answers, as
   *  `point` or `point#id`. Absent when there are none. Entries mean the module is
   *  installed and running and INERT, which is otherwise invisible. */
  unmet?: string[];
}

/** Where an installed module came from, as the server recorded it at install. */
export interface ModuleOrigin {
  kind: 'registry' | 'upload' | 'url' | 'unknown';
  url?: string;
  /** Unix seconds; 0 when the install predates origin tracking. */
  installedAt: number;
  /** The binary on disk is newer than the installed artifact, i.e. a local
   *  build replaced it. */
  localBuild: boolean;
  /** The official registry listed it. False too for an install that predates
   *  this record. */
  official: boolean;
}

export const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** A module with a process of its own that does not say what it does. */
export const declaresNothing = (m: Pick<AdminModule, 'hasSidecar' | 'permissions'>): boolean =>
  m.hasSidecar && !m.permissions;

/** The one search rule for module lists: id, name and description. */
export function matchesQuery(
  m: { id: string; name: string; description?: string | null },
  query: string,
): boolean {
  const q = query.trim().toLowerCase();
  if (!q) {
    return true;
  }
  return [m.id, m.name, m.description ?? ''].some((s) => s.toLowerCase().includes(q));
}

/** The catalog offers a newer version of an installed module, and this server can take it. */
export const canUpdate = (m: StoreModule | undefined): boolean =>
  !!m && m.updateAvailable && m.compatible;

export class UninstallConflictError extends Error {
  readonly dependents: string[];

  constructor(msg: string, dependents: string[]) {
    super(msg);
    this.name = 'UninstallConflictError';
    this.dependents = dependents;
  }
}

function adminFetch(client: KromaClient, path: string, init?: RequestInit): Promise<Response> {
  return fetch(`${client.baseUrl}/api/admin${path}`, {
    ...init,
    headers: {
      ...client.authHeaders(),
      ...init?.headers,
    },
  });
}

async function adminApi<T>(client: KromaClient, path: string, init?: RequestInit): Promise<T> {
  const res = await adminFetch(client, path, {
    ...init,
    headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
  });
  if (!res.ok) {
    throw await refusal(res, `${init?.method ?? 'GET'} ${path}`);
  }
  return (res.status === 204 ? undefined : await res.json()) as T;
}

function postJson(client: KromaClient, path: string, body: unknown): Promise<unknown> {
  return adminApi<unknown>(client, path, { method: 'POST', body: JSON.stringify(body) });
}

function refusalBody(text: string): ApiErrorBody {
  try {
    return ApiErrorBody.parse(JSON.parse(text));
  } catch {
    return { error: text };
  }
}

async function refusal(res: Response, what: string): Promise<KromaApiError> {
  const body = refusalBody(await res.text().catch(() => ''));
  return new KromaApiError(res.status, body.error || `${what} failed (${res.status})`, body);
}

async function inspectBundle(client: KromaClient, file: Blob): Promise<StoreBundleInspection> {
  const res = await adminFetch(client, '/store/inspect', { method: 'POST', body: file });
  if (!res.ok) {
    throw await refusal(res, 'inspect');
  }
  return StoreBundleInspection.parse(await res.json());
}

async function installBundle(client: KromaClient, file: Blob): Promise<void> {
  const res = await adminFetch(client, '/store/install', { method: 'POST', body: file });
  if (!res.ok) {
    throw await refusal(res, 'install');
  }
}

async function restartModule(client: KromaClient, id: string): Promise<ModuleRestartResult> {
  const path = `/modules/${encodeURIComponent(id)}/restart`;
  const res = await adminFetch(client, path, { method: 'POST' });
  if (!res.ok) {
    throw await refusal(res, 'restart');
  }
  return ModuleRestartResult.parse(await res.json());
}

async function uninstallModule(client: KromaClient, id: string, query: string): Promise<void> {
  const path = `/store/${encodeURIComponent(id)}${query}`;
  const res = await adminFetch(client, path, { method: 'DELETE' });
  if (res.status === 409) {
    const conflict = StoreUninstallConflict.parse(await res.json());
    throw new UninstallConflictError(conflict.error, conflict.dependents);
  }
  if (!res.ok) {
    throw await refusal(res, 'uninstall');
  }
}

/** Bind admin operations to the router-owned authenticated client. A `.kmod`
 *  goes up as the raw file, without the JSON content type; an install streams
 *  its progress as `module.op.*` events while the call is in flight; an
 *  update with no `ids` takes every outdated module; and an uninstall throws
 *  `UninstallConflictError` while enabled modules depend on the target, unless
 *  it is `force`d. */
export function createAdminApi(client: KromaClient) {
  return {
    adminApi: <T>(path: string, init?: RequestInit) => adminApi<T>(client, path, init),
    fetchAdminModules: () => adminApi<AdminModule[]>(client, '/modules'),
    setModuleEnabled: async (id: string, enabled: boolean): Promise<ModuleEnabledResult> =>
      ModuleEnabledResult.parse(
        await postJson(client, `/modules/${encodeURIComponent(id)}/enabled`, { enabled }),
      ),
    fetchStoreCatalog: async (): Promise<StoreCatalog> =>
      StoreCatalog.parse(await adminApi<unknown>(client, '/store/catalog')),
    fetchInstallPlan: async (id: string, include: string[] = []): Promise<StorePlan> =>
      StorePlan.parse(await postJson(client, '/store/plan', { id, include })),
    installById: async (id: string, include: string[] = []): Promise<StoreInstallReport> =>
      StoreInstallReport.parse(await postJson(client, '/store/install-id', { id, include })),
    updateModules: async (ids?: string[]): Promise<StoreUpdateResult> =>
      StoreUpdateResult.parse(await postJson(client, '/store/update', ids ? { ids } : {})),
    previewRegistry: async (url: string): Promise<StoreRegistryPreview> =>
      StoreRegistryPreview.parse(await postJson(client, '/store/registry-preview', { url })),
    uninstallModule: (id: string, force = false) =>
      uninstallModule(client, id, force ? '?force=true' : ''),
    installBundle: (file: Blob) => installBundle(client, file),
    inspectBundle: (file: Blob) => inspectBundle(client, file),
    restartModule: (id: string) => restartModule(client, id),
  };
}
