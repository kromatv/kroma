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

type Failed = (error: unknown) => void;

function once(full: ReturnType<typeof createFullSet>, onFailed: Failed) {
  let settling: Promise<void> | null = null;
  let settled = false;
  return (loaders: RemoteLoaders): Promise<void> | null => {
    settling ??= full
      .provide(loaders)
      .catch(onFailed)
      .then(() => {
        settled = true;
      });
    return settled ? null : settling;
  };
}

/** Puts the shared modules on the global a module bundle reads, for one host:
 *  the few an entry declared, or all of them once anything needs more.
 *  `onFailed` hears why a load did not work, and `ready` answers null once all of
 *  them are there. */
export function createSharedGate(onFailed: Failed) {
  const full = createFullSet();
  const ready = once(full, onFailed);

  async function provideNeeded(specs: readonly RemoteSpec[], loaders: RemoteLoaders) {
    const declared = await declaredReads(specs, loaders);
    if (!declared) {
      return full.provide(loaders);
    }
    installStandIns(await loaders.provideEntryShared(declared));
  }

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
