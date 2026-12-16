import { useAdminHost } from '@kromatv/module-sdk';
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from 'react';
import type { ActiveModule, StoreOp } from '#admin/features/modules/module-ops';
import { createStoreOps, type StoreOps } from '#admin/features/modules/module-ops-store';

const StoreOpsContext = createContext<StoreOps | null>(null);

const NO_OPS: Record<string, StoreOp> = Object.freeze({});
const noOps = () => NO_OPS;
const noSubscription = () => () => {};

/** One history of store operations for every page and dialog of the console,
 *  so a dialog opened late still sees the frames heard before it. */
export function ModuleOpsProvider({ children }: Readonly<{ children: ReactNode }>) {
  const { client } = useAdminHost();
  const [store] = useState(() => createStoreOps(client.baseUrl, client));
  useEffect(() => () => store.dispose(), [store]);
  return <StoreOpsContext value={store}>{children}</StoreOpsContext>;
}

function activeIn(ops: Record<string, StoreOp>): Map<string, ActiveModule> {
  const running = Object.values(ops).filter((op) => !op.finished);
  const entries = running.flatMap((op) =>
    Object.values(op.modules).map((m): [string, ActiveModule] => [m.id, { ...m, op: op.op }]),
  );
  return new Map(entries);
}

/** The console's store operations, and the state of each module an unfinished
 *  one is working on. Outside a console, none. */
export function useModuleOps(): {
  ops: Record<string, StoreOp>;
  activeByModule: Map<string, ActiveModule>;
} {
  const store = useContext(StoreOpsContext);
  const ops = useSyncExternalStore(
    store?.subscribe ?? noSubscription,
    store?.getSnapshot ?? noOps,
    noOps,
  );
  const activeByModule = useMemo(() => activeIn(ops), [ops]);
  return { ops, activeByModule };
}
