import type { AdminModule } from '@kromatv/admin';
import { hasPermission } from '@kromatv/client/accounts';
import { useT } from '@kromatv/ui';
import { useQuery } from '@tanstack/react-query';
import { moduleCommandActions } from '#web/features/admin/module-command-actions';
import { useModuleRuns } from '#web/features/admin/use-module-runs.hook';
import type { CommandActionDef } from '#web/shared/lib/commands/command-menu';
import { useAuth } from '#web/shared/lib/providers/auth';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

/** The installed modules, and what the command menu offers to do to each: what the
 *  module's own page offers, with the same confirmation before an uninstall, and the
 *  same second one when other modules still depend on it. */
export function useModuleActions(): {
  modules: readonly AdminModule[];
  actionsOf: (module: AdminModule) => CommandActionDef[];
} {
  const t = useT();
  const { user } = useAuth();
  const { moduleApi } = useWebRuntime();
  const runs = useModuleRuns();
  const { data: modules = [] } = useQuery({
    queryKey: ['admin', 'modules'],
    queryFn: moduleApi.fetchAdminModules,
    enabled: !!user && hasPermission(user, 'settings.manage'),
  });
  return { modules, actionsOf: (module) => moduleCommandActions(module, { t, runs }) };
}
