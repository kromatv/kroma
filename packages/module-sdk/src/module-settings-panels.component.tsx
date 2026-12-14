import { Box } from '@kromatv/ui/kit';
import { type ReactNode, Suspense } from 'react';
import { useModuleSettingsPanels } from './module-host';
import { ModuleScope } from './scope';

/** The settings panels a module's frontend registers, under `heading`, on the
 *  module's page of the console. Nothing while it registers none. */
export function ModuleSettingsPanels({
  moduleId,
  heading,
}: Readonly<{ moduleId: string; heading: ReactNode }>) {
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
