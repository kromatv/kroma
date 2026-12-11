import {
  createHostBase,
  type HostSource,
  type KromaHost,
  type ModuleContributions,
  type ModuleHostState,
  moduleContributions,
} from '@kromatv/module-sdk';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { NativeModules } from './native-modules';

interface Snapshot {
  host: KromaHost | null;
  contributions: ModuleContributions;
  failures: ReadonlyMap<string, string>;
}

const STARTING: Snapshot = {
  host: null,
  contributions: { nav: [], routes: [], panels: [] },
  failures: new Map(),
};

const NONE_OFF: ReadonlySet<string> = new Set();

async function startHost(runtime: NativeModules, read: () => HostSource): Promise<KromaHost> {
  const base = createHostBase(read, runtime.bus);
  try {
    return await runtime.registry.start(base);
  } catch {
    return { ...base, getModuleApi: () => undefined };
  }
}

async function snapshotOf(runtime: NativeModules, read: () => HostSource): Promise<Snapshot> {
  await runtime.load();
  const host = await startHost(runtime, read);
  return {
    host,
    contributions: moduleContributions(runtime.registry),
    failures: new Map(runtime.failures),
  };
}

/** The module host state of `runtime`, loaded on mount and on every
 *  `refresh`, with what each module that failed to load failed on. Its host
 *  reads `current` as it was at the last render, so a module sees the account,
 *  translator and locale of the moment it asks. */
export function useNativeModuleHost(
  runtime: NativeModules,
  current: HostSource,
): { state: ModuleHostState; failures: ReadonlyMap<string, string> } {
  const latest = useRef(current);
  useEffect(() => {
    latest.current = current;
  });
  const [snapshot, setSnapshot] = useState(STARTING);
  const refresh = useCallback(
    () => snapshotOf(runtime, () => latest.current).then(setSnapshot),
    [runtime],
  );
  useEffect(() => {
    void refresh();
    return runtime.dispose;
  }, [refresh, runtime]);
  const state = useMemo<ModuleHostState>(
    () => ({
      registry: runtime.registry,
      host: snapshot.host,
      ...snapshot.contributions,
      disabledIds: NONE_OFF,
      refresh,
    }),
    [runtime, snapshot, refresh],
  );
  return { state, failures: snapshot.failures };
}
