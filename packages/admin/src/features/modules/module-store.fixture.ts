import { User } from '@kromatv/client/accounts';
import { StoreCatalog, StoreModule, type StoreRegistry } from '@kromatv/client/modules';
import { type Mocked, vi } from 'vitest';
import type { AdminModule, createAdminApi } from '#admin/shared/module-api/module-api';

type ModuleApi = ReturnType<typeof createAdminApi>;

/** An account that may manage the server's settings, and so its modules. */
export const OWNER = User.parse({
  id: 'u-0',
  email: 'owner@example.test',
  username: 'owner',
  permissions: ['settings.manage'],
  createdAt: '2026-01-01T00:00:00Z',
  hasPin: false,
});

/** A module the server holds: enabled, running and removable unless `manifest`
 *  says otherwise. */
export function heldModule(id: string, manifest: Partial<AdminModule> = {}): AdminModule {
  return {
    id,
    name: id,
    version: '1.0.0',
    enabled: true,
    removable: true,
    running: true,
    hasSidecar: true,
    permissions: { net: { connect: [{ purpose: 'api', to: ['public'] }] } },
    ...manifest,
  };
}

/** A row of the catalog: compatible, not installed, from the official
 *  registry, unless `row` says otherwise. */
export function catalogRow(id: string, row: Record<string, unknown> = {}): StoreModule {
  return StoreModule.parse({
    id,
    name: id,
    version: '1.0.0',
    description: `What ${id} does`,
    library: false,
    dependencies: {},
    optionalDependencies: {},
    contributes: [],
    consumes: [],
    updateAvailable: false,
    compatible: true,
    source: 'Official',
    ...row,
  });
}

const OFFICIAL: StoreRegistry = {
  name: 'Official',
  url: 'https://modules.kroma.test/registry.json',
  official: true,
  community: false,
  enabled: true,
  moduleCount: 1,
  shadowed: [],
};

/** The merged catalog of the official registry offering `modules`. */
export function catalogOf(modules: StoreModule[], error?: string): StoreCatalog {
  return StoreCatalog.parse({
    schema: 1,
    serverVersion: '0.4.0',
    registryUrl: OFFICIAL.url,
    error,
    registries: [OFFICIAL],
    modules,
  });
}

/** The module API a page reaches, every call a mock to answer per test. */
export function moduleApiMock(): Mocked<Omit<ModuleApi, 'adminApi'>> & Pick<ModuleApi, 'adminApi'> {
  return {
    adminApi: vi.fn<(path: string) => Promise<never>>(),
    fetchAdminModules: vi.fn(),
    fetchStoreCatalog: vi.fn(),
    setModuleEnabled: vi.fn(),
    fetchInstallPlan: vi.fn(),
    installById: vi.fn(),
    updateModules: vi.fn(),
    previewRegistry: vi.fn(),
    uninstallModule: vi.fn(),
    installBundle: vi.fn(),
    inspectBundle: vi.fn(),
    restartModule: vi.fn(),
  };
}
