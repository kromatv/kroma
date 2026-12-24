import type { EntryReads } from '@kromatv/client/modules';
import type { RemoteLoaders } from './remote-loaders';
import type { RemoteSpec } from './remote-specs';
import { installShared, installStandIns } from './shared-scope';

const readsOf = (spec: RemoteSpec, loaders: RemoteLoaders): Promise<EntryReads | null> =>
  spec.listed ? Promise.resolve(spec.reads) : loaders.readDeclaration(spec.declaration);

async function declaredReads(
  specs: readonly RemoteSpec[],
  loaders: RemoteLoaders,
): Promise<EntryReads[] | null> {
  const reads = await Promise.all(specs.map((spec) => readsOf(spec, loaders)));
  const declared = reads.filter((read) => read !== null);
  return declared.length === reads.length ? declared : null;
}

function createFullSet() {
  let loading: Promise<void> | null = null;

  function provide(loaders: RemoteLoaders): Promise<void> {
    loading ??= loaders
      .provideShared()
      .then(installShared)
      .catch((error) => {
        loading = null;
        throw error;
      });
    return loading;
  }

  return { provide, started: () => loading };
}

/** Puts the shared modules on the global a module bundle reads, for one host:
 *  the few an entry declared, or all of them once anything needs more.
 *  `onFailed` hears why a load did not work. */
export function createSharedGate(onFailed: (error: unknown) => void) {
  const full = createFullSet();
  let settled: Promise<void> | null = null;

  /** Settles once every shared module is on the global, loading them on the
   *  first call, and returns the same promise every call after. It never
   *  rejects: a module page that still cannot load fails on its own import. */
  function ready(loaders: RemoteLoaders): Promise<void> {
    settled ??= full.provide(loaders).catch(onFailed);
    return settled;
  }

  async function provideNeeded(specs: readonly RemoteSpec[], loaders: RemoteLoaders) {
    const declared = await declaredReads(specs, loaders);
    if (!declared) {
      return full.provide(loaders);
    }
    installStandIns(await loaders.provideEntryShared(declared));
  }

  /** Whether everything `specs` read is on the global now. */
  async function provideFor(
    specs: readonly RemoteSpec[],
    loaders: RemoteLoaders,
  ): Promise<boolean> {
    try {
      await (full.started() ?? provideNeeded(specs, loaders));
      return true;
    } catch (error) {
      onFailed(error);
      return false;
    }
  }

  return { ready, provideFor };
}
