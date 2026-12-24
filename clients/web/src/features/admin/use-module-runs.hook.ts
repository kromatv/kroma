import { type AdminModule, message } from '@kromatv/admin';
import { useT } from '@kromatv/ui';
import { toast } from '@kromatv/ui/kit';
import type { ModuleRuns } from '#web/features/admin/module-command-actions';
import { useModuleUninstall } from '#web/features/admin/use-module-uninstall.hook';
import { useRefreshModules } from '#web/modules/module-host-provider.component';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

const act = (work: (module: AdminModule) => Promise<void>) => (module: AdminModule) => async () => {
  try {
    await work(module);
  } catch (error) {
    toast({ message: message(error), icon: 'alert-triangle' });
  }
};

/** What changes a module from the command menu. Each one reads the modules
 *  again and says what it did, or why it could not. */
export function useModuleRuns(): ModuleRuns {
  const t = useT();
  const { moduleApi } = useWebRuntime();
  const refresh = useRefreshModules();
  const uninstall = useModuleUninstall();

  return {
    toggle: act(async ({ id, name, enabled }) => {
      const { warning } = await moduleApi.setModuleEnabled(id, !enabled);
      await refresh();
      const done = t(enabled ? 'commands.moduleDisabled' : 'commands.moduleEnabled', { name });
      toast({ message: done, detail: warning ?? undefined, tone: warning ? 'plain' : 'success' });
    }),
    restart: act(async ({ id, name }) => {
      await moduleApi.restartModule(id);
      await refresh();
      toast({ message: t('commands.moduleRestarted', { name }), tone: 'success' });
    }),
    uninstall: act(async (module) => {
      if (await uninstall(module)) {
        await refresh();
        toast({ message: t('commands.moduleUninstalled', { name: module.name }), tone: 'success' });
      }
    }),
  };
}
