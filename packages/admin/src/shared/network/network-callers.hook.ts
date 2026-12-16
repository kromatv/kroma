import { useT } from '@kromatv/ui';
import { useCallback } from 'react';
import { useModuleName } from '#admin/shared/module-api/module-name.hook';

export const CORE_CALLER = 'core';

/** Names a caller for a reader: the server by name, a module by the name its
 * manifest gives, and an id nothing on this server answers to as itself. */
export function useCallerName(): (caller: string) => string {
  const t = useT();
  const moduleName = useModuleName();
  return useCallback(
    (caller: string) =>
      caller === CORE_CALLER ? t('network.callerCore') : (moduleName(caller) ?? caller),
    [moduleName, t],
  );
}
