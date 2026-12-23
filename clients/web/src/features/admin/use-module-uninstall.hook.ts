import { type AdminModule, UninstallConflictError } from '@kromatv/admin';
import { useT } from '@kromatv/ui';
import { useConfirm } from '@kromatv/ui/kit';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

/** Uninstalls a module, asking a second time when others still depend on it.
 *  Resolves to whether it is gone. */
export function useModuleUninstall(): (module: AdminModule) => Promise<boolean> {
  const t = useT();
  const { moduleApi } = useWebRuntime();
  const confirm = useConfirm();

  const removeAnyway = async ({ id, name }: AdminModule, dependents: readonly string[]) => {
    const sure = await confirm({
      title: t('admin.modulesUninstall'),
      message: t('admin.modulesUninstallDependentsMsg', { list: dependents.join(', '), name }),
      confirmLabel: t('admin.modulesUninstallForce'),
      cancelLabel: t('common.cancel'),
      destructive: true,
    });
    if (sure) {
      await moduleApi.uninstallModule(id, true);
    }
    return sure;
  };

  return async (module) => {
    try {
      await moduleApi.uninstallModule(module.id);
      return true;
    } catch (error) {
      if (error instanceof UninstallConflictError) {
        return removeAnyway(module, error.dependents);
      }
      throw error;
    }
  };
}
