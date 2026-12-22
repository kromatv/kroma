import { folderName } from '@kromatv/admin';
import { apiErrorText } from '@kromatv/client';
import type { LibraryId } from '@kromatv/client/media';
import { useAsyncAction } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ownLibraries } from '#web/features/setup/media/own-libraries';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';
import { useRefused } from '#web/shared/lib/use-refused.hook';

const LIBRARIES = ['setup', 'libraries'] as const;

function oneAtATime<T>(items: readonly T[], run: (item: T) => Promise<unknown>): Promise<unknown> {
  return items.reduce<Promise<unknown>>(
    (earlier, item) => earlier.then(() => run(item)),
    Promise.resolve(),
  );
}

function useRefresh() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: LIBRARIES });
}

/** The libraries somebody added to the server, once it has answered. */
export function useOwnLibraries() {
  const { client } = useWebRuntime();
  const { data } = useQuery({
    queryKey: LIBRARIES,
    queryFn: async () => (await client.library.list()).libraries,
    select: ownLibraries,
  });
  return data;
}

/** Makes a library of each folder, one after the other, and stops at the
 * first the server refuses. */
export function useAddFolders(onAdded: () => void) {
  const t = useT();
  const { client } = useWebRuntime();
  const refresh = useRefresh();
  const { busy, error, run } = useAsyncAction();
  const add = (folders: readonly string[]) =>
    run(
      async () => {
        await oneAtATime(folders, (folder) =>
          client.library.create({ name: folderName(folder), folders: [folder] }),
        );
        await refresh();
        onAdded();
      },
      (cause) => apiErrorText(cause, t('setup.mediaFailed')),
    );
  return { busy, error, add };
}

/** Takes a library out of the server. One it did not take out stays listed, and
 * the owner is told why. */
export function useRemoveLibrary() {
  const { client } = useWebRuntime();
  const refresh = useRefresh();
  const refused = useRefused();
  return async (id: LibraryId) => {
    await client.library.delete(id).catch(refused);
    await refresh();
  };
}
