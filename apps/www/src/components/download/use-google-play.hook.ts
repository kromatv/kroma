import { useDownloadChannel } from '#site/components/download/channel';
import { isOnGooglePlay } from '#site/lib/baked-stores';

/** Whether the chosen channel comes from Google Play: the stable one, once it is there for everyone. */
export function useGooglePlay(): boolean {
  const { channel } = useDownloadChannel();
  return isOnGooglePlay && channel === 'stable';
}
