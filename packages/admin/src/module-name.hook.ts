import { useModules } from '@kromatv/module-sdk';
import { useMemo } from 'react';

/** The name an installed module's manifest gives it, by id, and `undefined`
 *  for an id no installed module answers to. */
export function useModuleName(): (id: string) => string | undefined {
  const modules = useModules();
  return useMemo(() => {
    const names = new Map<string, string>(modules.map((module) => [module.id, module.name]));
    return (id: string) => names.get(id);
  }, [modules]);
}
