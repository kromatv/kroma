import { useQuery } from '@tanstack/react-query';
import { useHomeFeed } from './home-feed.hook';
import { servesHero } from './home-sections';
import { useRecheckServer } from './offline/offline';
import { useClient } from './session';

/** What the home is drawn from: its sections, the titles left to finish, the
 *  one featured title of a server that lays no hero, and the pull that asks for
 *  all of it again. */
export function useHomeQueries() {
  const client = useClient();
  const recheck = useRecheckServer();
  const home = useHomeFeed();
  const olderServer = home.data !== undefined && !servesHero(home.data);
  const featured = useQuery({
    ...client.query.media.featured(),
    staleTime: 5 * 60_000,
    enabled: olderServer,
  });
  const resumable = useQuery({
    ...client.query.playback.continueWatching(),
    staleTime: 30_000,
  });

  const refresh = () => {
    recheck();
    void home.refetch();
    void resumable.refetch();
    if (olderServer) {
      void featured.refetch();
    }
  };

  return {
    home,
    featured: olderServer ? featured.data : null,
    resumable: resumable.data ?? [],
    refresh,
  };
}
