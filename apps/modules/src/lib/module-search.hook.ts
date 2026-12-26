import { matches } from '@kromatv/registry';
import { useMemo, useState } from 'react';
import type { ListedModule } from '#site/lib/listed-module';

/** A search over the loaded catalog. */
export interface ModuleSearch {
  query: string;
  search: (next: string) => void;
  /** The modules that answer the query, or `null` while there is none. */
  found: readonly ListedModule[] | null;
}

/** The query and what answers it. */
export function useModuleSearch(modules: readonly ListedModule[]): ModuleSearch {
  const [query, setQuery] = useState('');
  const found = useMemo(
    () => (query.trim() ? modules.filter((module) => matches(module, query)) : null),
    [modules, query],
  );
  return { query, search: setQuery, found };
}
