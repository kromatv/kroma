import { Box } from '@kromatv/ui/kit';
import { ModuleSettings } from '#admin/features/modules/module-detail-sections.component';
import { ModuleLogs } from '#admin/features/modules/module-logs.component';
import { ModuleNetwork } from '#admin/features/modules/module-network.component';
import { RestartCallout } from '#admin/features/modules/module-restart-callout.component';
import type { ModuleRestart } from '#admin/features/modules/use-module-restart.hook';
import type { AdminModule } from '#admin/shared/module-api/module-api';

interface ModuleManageProps {
  module: AdminModule;
  restart: ModuleRestart;
}

/** What the owner of the server runs a module with: its settings, a restart,
 *  what it reached and what it logged. */
export function ModuleManage({ module, restart }: Readonly<ModuleManageProps>) {
  return (
    <Box gap={32}>
      <ModuleSettings module={module} />
      {module.enabled && module.hasSidecar ? (
        <RestartCallout module={module} restart={restart} />
      ) : null}
      <ModuleNetwork id={module.id} />
      <ModuleLogs id={module.id} />
    </Box>
  );
}
