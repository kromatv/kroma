import type { StoreModule, StoreUpdateResult } from '@kromatv/client/modules';
import { moduleWords } from '@kromatv/core';
import type { Translate } from '@kromatv/i18n';
import { useAsyncAction } from '@kromatv/module-sdk';
import { useLocale, useT } from '@kromatv/ui';
import { message } from '#admin/shared/module-api/module-api';
import { InstallModal } from '#admin/features/modules/module-install.component';
import { useModuleApi } from '#admin/shared/module-api/use-module-api.hook';

type RefreshAll = () => Promise<void>;

function installWith(refreshAll: RefreshAll) {
  return async (id: string) => {
    if (await InstallModal.call({ id })) {
      void refreshAll();
    }
  };
}

type NameOf = (id: string) => string;

function updateFailure(result: StoreUpdateResult, nameOf: NameOf, t: Translate): string | null {
  if (result.failed.length > 0) {
    return result.failed.map((f) => `${nameOf(f.id)}: ${f.error}`).join(' · ');
  }
  if (result.needsConsent.length > 0) {
    const list = result.needsConsent.map(nameOf).join(', ');
    return t('admin.modulesNeedsConsent', { list });
  }
  return null;
}

function useNameOf(modules: readonly StoreModule[]): NameOf {
  const locale = useLocale();
  return (id) => {
    const module = modules.find((m) => m.id === id);
    return module ? moduleWords(module, locale).name : id;
  };
}

/** Updates the modules the catalog has newer versions of: all at once, or one,
 *  where an update that asks for more access goes through its install plan so
 *  the operator sees what they accept. */
export function useModuleUpdates(updates: readonly StoreModule[], refreshAll: RefreshAll) {
  const t = useT();
  const moduleApi = useModuleApi();
  const nameOf = useNameOf(updates);
  const install = installWith(refreshAll);
  const { busy, error, run } = useAsyncAction();
  const widening = new Set<string>(updates.filter((m) => m.widensPermissions).map((m) => m.id));
  const update = (ids?: string[]) =>
    void run(async () => {
      const result = await moduleApi.updateModules(ids);
      await refreshAll();
      const failure = updateFailure(result, nameOf, t);
      if (failure) {
        throw new Error(failure);
      }
    }, message);
  const updateOne = (id: string) => {
    if (widening.has(id)) {
      void install(id);
    } else {
      update([id]);
    }
  };
  return { busy, error, install, updateOne, updateAll: () => update() };
}
