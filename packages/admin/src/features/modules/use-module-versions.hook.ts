import { useAsyncAction, usePoll } from '@kromatv/module-sdk';
import { type AdminModule, message } from '#admin/shared/module-api/module-api';
import { useModuleApi } from '#admin/shared/module-api/use-module-api.hook';

const VERSIONS_POLL_MS = 300000;

/** Every version of module `id` its registry serves, newest first. */
export function useModuleVersions(id: string) {
  const moduleApi = useModuleApi();
  return usePoll(
    ['admin', 'store', 'versions', id],
    () => moduleApi.fetchModuleVersions(id),
    VERSIONS_POLL_MS,
  );
}

/** Whether updates leave `module` at the version it is at, and `toggle`, which
 *  changes that and then runs `done`. */
export function useModuleKeep({ id, origin }: AdminModule, done: () => void) {
  const moduleApi = useModuleApi();
  const { busy, error, run } = useAsyncAction();
  const held = origin?.held === true;
  const toggle = () =>
    void run(async () => {
      await moduleApi.setModuleHeld(id, !held);
      done();
    }, message);
  return { held, busy, error, toggle };
}
