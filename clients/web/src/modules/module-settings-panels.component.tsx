import type { ModulePanelsProps } from '@kromatv/admin';
import { ModuleScope } from '@kromatv/module-sdk';
import { Box } from '@kromatv/ui/kit';
import { Suspense } from 'react';
import { useModuleSettingsPanels } from '#web/modules/module-host-provider.component';

/** The settings panels a module's frontend registers, under `heading`, on the
 *  module's page of the console. Nothing while it registers none. */
export function ModuleSettingsPanels({ moduleId, heading }: Readonly<ModulePanelsProps>) {
  const { host, panels } = useModuleSettingsPanels(moduleId);
  if (!host || panels.length === 0) {
    return null;
  }
  return (
    <Box>
      {heading}
      {panels.map(({ id, component: Panel }) => (
        <Box key={id} mb={12}>
          <Suspense fallback={null}>
            <ModuleScope id={moduleId}>
              <Panel host={host} />
            </ModuleScope>
          </Suspense>
        </Box>
      ))}
    </Box>
  );
}
