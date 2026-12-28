import { modulesQuery } from '@kromatv/app';
import type { ModuleInfo } from '@kromatv/client/modules';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createModuleRuntime, type ModuleRuntime } from '#web/modules/registry';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

/** One module runtime for the page. It starts from the list this browser kept of
 *  the last visit when there is one, and asks the server for it otherwise. */
export function useModuleRuntime(): ModuleRuntime {
  const { client, kept } = useWebRuntime();
  const queryClient = useQueryClient();
  const [runtime] = useState(() =>
    createModuleRuntime(async () => {
      await kept.restored;
      const query = modulesQuery(client);
      const known = queryClient.getQueryState(query.queryKey);
      return known?.data && !known.isInvalidated ? known.data : queryClient.query(query);
    }),
  );
  return runtime;
}

interface ModuleSet {
  runtime: ModuleRuntime;
  /** The list the server gave last. */
  listed: readonly ModuleInfo[] | undefined;
  /** Whether the modules have started. */
  started: boolean;
  /** Has the host read its modules again. */
  onChange: () => void;
}

/** Keeps the modules of the page those the server lists, and answers how to ask
 *  for that after an install. */
export function useModuleSet({ runtime, listed, started, onChange }: ModuleSet) {
  const queryClient = useQueryClient();
  const taken = useRef<ModuleSet['listed']>(undefined);

  useEffect(() => {
    if (!started || !listed || taken.current === listed) {
      return;
    }
    taken.current = listed;
    if (!runtime.remotes.isUpToDate(listed)) {
      void runtime.remotes.loadRuntimeRemotes(runtime.registry).then(onChange);
    }
  }, [runtime, listed, started, onChange]);

  return useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: ['modules'] });
    await runtime.remotes.loadRuntimeRemotes(runtime.registry);
    await queryClient.invalidateQueries({ queryKey: ['admin', 'modules'] });
    onChange();
  }, [queryClient, runtime, onChange]);
}
