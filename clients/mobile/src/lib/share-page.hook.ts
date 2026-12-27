import { shareableLink } from '@kromatv/app';
import { Share } from 'react-native';
import { useSession } from '#mobile/lib/session';

/** Opens the phone's share sheet on a link to `path` of the server in use,
 *  which opens in the KROMA app wherever that is installed. */
export function useSharePage(): (path: string) => void {
  const { client, serverUrl } = useSession();
  return (path) => {
    if (client && serverUrl) {
      void shareableLink(client, { origin: serverUrl, path })
        .then((message) => Share.share({ message }))
        .catch(() => undefined);
    }
  };
}
