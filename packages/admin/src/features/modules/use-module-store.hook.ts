import type { StoreModule, StoreUpdateResult } from '@kromatv/client/modules';
import type { Translate } from '@kromatv/i18n';
import { useAsyncAction } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { useAdminPlatform } from '#admin/shared/platform/admin-platform';
import { message } from '#admin/shared/module-api/module-api';
import { InstallModal } from '#admin/features/modules/module-install.component';
import { UploadConsentModal } from '#admin/features/modules/module-upload-consent.component';
import { useModuleApi } from '#admin/shared/module-api/use-module-api.hook';

const BUNDLE_KINDS = ['.kmod', '.tar'];

type RefreshAll = () => Promise<void>;

function installWith(refreshAll: RefreshAll) {
  return async (id: string) => {
    if (await InstallModal.call({ id })) {
      void refreshAll();
    }
  };
}

function updateFailure(result: StoreUpdateResult, t: Translate): string | null {
  if (result.failed.length > 0) {
    return result.failed.map((f) => `${f.id}: ${f.error}`).join(' · ');
  }
  if (result.needsConsent.length > 0) {
    return t('admin.modulesNeedsConsent', { list: result.needsConsent.join(', ') });
  }
  return null;
}

/** Updates the modules the catalog has newer versions of: all at once, or one,
 *  where an update that asks for more access goes through its install plan so
 *  the operator sees what they accept. */
export function useModuleUpdates(updates: readonly StoreModule[], refreshAll: RefreshAll) {
  const t = useT();
  const moduleApi = useModuleApi();
  const install = installWith(refreshAll);
  const { busy, error, run } = useAsyncAction();
  const widening = new Set<string>(updates.filter((m) => m.widensPermissions).map((m) => m.id));
  const update = (ids?: string[]) =>
    void run(async () => {
      const result = await moduleApi.updateModules(ids);
      await refreshAll();
      const failure = updateFailure(result, t);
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

/** Installs a `.kmod` the operator picks on their device, once they accepted
 *  what it declares. */
export function useBundleUpload(refreshAll: RefreshAll) {
  const moduleApi = useModuleApi();
  const { pickFile } = useAdminPlatform();
  const { busy, error, run } = useAsyncAction();
  const upload = () =>
    void run(async () => {
      const file = await pickFile(BUNDLE_KINDS);
      if (!file) {
        return;
      }
      const bundle = await moduleApi.inspectBundle(file.data);
      if (await UploadConsentModal.call({ bundle })) {
        await moduleApi.installBundle(file.data);
        await refreshAll();
      }
    }, message);
  return { busy, error, upload };
}
