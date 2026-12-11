import { useT } from '@kromatv/ui';
import { useCallback, useMemo } from 'react';
import { useModules } from '@kromatv/module-sdk';

export const CORE_CALLER = 'core';

/** Names a caller for a reader: the server by name, a module by the name its
 * manifest gives, and an id nothing on this server answers to as itself. */
export function useCallerName(): (caller: string) => string {
  const t = useT();
  const modules = useModules();
  const names = useMemo(
    () => new Map<string, string>(modules.map((module) => [module.id, module.name])),
    [modules],
  );
  return useCallback(
    (caller: string) =>
      caller === CORE_CALLER ? t('network.callerCore') : (names.get(caller) ?? caller),
    [names, t],
  );
}
