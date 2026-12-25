import { useDownloads } from '#mobile/lib/downloads';
import { useSession } from '#mobile/lib/session';

/** Takes a deleted account, and what it downloaded, off this phone. */
export function useAccountGone() {
  const { signOut } = useSession();
  const { entries, remove } = useDownloads();
  return async () => {
    await Promise.allSettled(entries.map(({ itemId }) => remove(itemId)));
    signOut();
  };
}
