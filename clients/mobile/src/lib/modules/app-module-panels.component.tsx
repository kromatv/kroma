import type { ModulePanelsProps } from '@kromatv/admin';
import { ModuleSettingsPanels } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { Box, Text } from '@kromatv/ui/kit';
import { useModuleFailure } from './module-failures';

/** A module's settings panels on its page of the console, or, when the app
 *  could not load the module's frontend, what that failed on. */
export function AppModulePanels({ moduleId, heading }: Readonly<ModulePanelsProps>) {
  const t = useT();
  const failure = useModuleFailure(moduleId);
  if (!failure) {
    return <ModuleSettingsPanels moduleId={moduleId} heading={heading} />;
  }
  return (
    <Box gap={8}>
      {heading}
      <Text variant="meta" color="danger">
        {t('admin.modulesAppFailed', { error: failure })}
      </Text>
    </Box>
  );
}
