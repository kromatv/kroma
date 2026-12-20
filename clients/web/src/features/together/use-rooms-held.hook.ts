import type { ModuleInfo } from '@kromatv/client/modules';
import { useQuery } from '@tanstack/react-query';
import { modulesQuery } from '#web/modules/remotes';
import { useKromaClient } from '#web/shared/lib/providers/web-runtime';

const TOGETHER_POINT = 'together';

const answersTogether = (modules: readonly ModuleInfo[]) =>
  modules.some(
    ({ enabled, contributes = [] }) =>
      enabled !== false && contributes.some(({ point }) => point === TOGETHER_POINT),
  );

/** Whether the server can hold rooms: an enabled module answers `together`.
 *  False while the module list loads or cannot be read. */
export function useRoomsHeld(): boolean {
  const client = useKromaClient();
  const { data = false } = useQuery({ ...modulesQuery(client), select: answersTogether });
  return data;
}
