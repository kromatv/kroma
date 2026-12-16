import { usePoll } from '@kromatv/module-sdk';
import { useState } from 'react';
import { useAdminPlatform } from '#admin/shared/platform/admin-platform';
import { message } from '#admin/shared/module-api/module-api';
import { useModuleApi } from '#admin/shared/module-api/use-module-api.hook';

const MODULES_POLL_MS = 30000;
const CATALOG_POLL_MS = 300000;

/** The installed modules and the store's catalog, polled, and one refresh that
 *  reloads both after the shell has picked up the change. */
export function useModuleData() {
  const moduleApi = useModuleApi();
  const { refreshModules } = useAdminPlatform();
  const { data: modules, reload } = usePoll(
    ['admin', 'modules'],
    moduleApi.fetchAdminModules,
    MODULES_POLL_MS,
  );
  const { data: catalog, reload: reloadCatalog } = usePoll(
    ['admin', 'store', 'catalog'],
    moduleApi.fetchStoreCatalog,
    CATALOG_POLL_MS,
  );
  const refreshAll = async () => {
    await refreshModules();
    await Promise.all([reload(), reloadCatalog()]);
  };
  return { modules, catalog, reload, reloadCatalog, refreshAll };
}

export interface ModuleToggle {
  busy: boolean;
  error: string | null;
  toggle: (enabled: boolean) => Promise<void>;
}

/** Toggle a module and surface the server's start warning (or the request
 * error) as `error`; `onDone` fires after every attempt. */
export function useModuleToggle(id: string, onDone?: () => void): ModuleToggle {
  const moduleApi = useModuleApi();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const toggle = async (enabled: boolean) => {
    setBusy(true);
    setError(null);
    try {
      const res = await moduleApi.setModuleEnabled(id, enabled);
      setError(res.warning ?? null);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
      onDone?.();
    }
  };
  return { busy, error, toggle };
}
