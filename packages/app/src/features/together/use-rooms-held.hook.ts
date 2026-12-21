import type { ModuleInfo } from '@kromatv/client/modules';
import { useQuery } from '@tanstack/react-query';
import { modulesQuery } from '#app/shared/modules/modules-query';
import { useSignedInClient } from '#app/shared/platform/app-platform';

const TOGETHER_POINT = 'together';

const answersTogether = (modules: readonly ModuleInfo[]) =>
  modules.some(
    ({ enabled, contributes = [] }) =>
      enabled !== false && contributes.some(({ point }) => point === TOGETHER_POINT),
  );

/** Whether the server can hold rooms: an enabled module answers `together`.
 *  False while the module list loads or cannot be read. */
export function useRoomsHeld(): boolean {
  const client = useSignedInClient();
  const { data = false } = useQuery({ ...modulesQuery(client), select: answersTogether });
  return data;
}
