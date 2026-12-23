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
  const modules = usePoll(['admin', 'modules'], moduleApi.fetchAdminModules, MODULES_POLL_MS);
  const catalog = usePoll(
    ['admin', 'store', 'catalog'],
    moduleApi.fetchStoreCatalog,
    CATALOG_POLL_MS,
  );
  const refreshAll = async () => {
    await refreshModules();
    await Promise.all([modules.reload(), catalog.reload()]);
  };
  return {
    modules: modules.data,
    catalog: catalog.data,
    reads: { modules, catalog },
    refreshAll,
  };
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
  const [refused, setRefused] = useState<string | null>(null);
  const toggle = async (enabled: boolean) => {
    setBusy(true);
    setRefused(null);
    try {
      const res = await moduleApi.setModuleEnabled(id, enabled);
      setRefused(res.warning ?? null);
    } catch (error) {
      setRefused(message(error));
    } finally {
      setBusy(false);
      onDone?.();
    }
  };
  return { busy, error: refused, toggle };
}
