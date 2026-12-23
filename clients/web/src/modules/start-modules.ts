import type { HostBase, KromaHost } from '@kromatv/module-sdk';
import type { ModuleRuntime } from '#web/modules/registry';

type Startable = Pick<ModuleRuntime, 'registry' | 'remotes' | 'listModules'>;

const switchedOff = ({ listModules }: Startable): Promise<ReadonlySet<string> | undefined> =>
  listModules().then(
    (listed) => new Set(listed.filter(({ enabled }) => enabled === false).map(({ id }) => id)),
    () => undefined,
  );

/** Loads the runtime modules, then starts all but the ones the operator has
 *  switched off, and all of them when the list cannot be read. `null` when the
 *  page left before they started. */
export async function startModules(
  runtime: Startable,
  base: HostBase,
  left: AbortSignal,
): Promise<KromaHost | null> {
  const off = switchedOff(runtime);
  await runtime.remotes.loadRuntimeRemotes(runtime.registry);
  const skip = await off;
  return left.aborted ? null : runtime.registry.start(base, skip);
}
