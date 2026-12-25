import { useSession } from '#mobile/lib/session';
import type { DownloadAccount } from './owners';

/** The account the phone's downloads answer for: the signed-in one, on its server. */
export function useDownloadAccount(): DownloadAccount | null {
  const { serverUrl, user } = useSession();
  const userId = user?.id ?? null;
  const kids = user?.kids === true;
  return serverUrl && userId ? { serverUrl, userId, kids } : null;
}
