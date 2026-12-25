import type { ItemId } from '@kromatv/client/media';
import type { Room } from '@kromatv/client/together';
import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { useNavigate, useRouter } from '@tanstack/react-router';
import { Player } from '#web/features/playback/player.component';
import { playerKey } from '#web/features/together/room-url';
import type { MovieView } from '#web/shared/lib/connection/api';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';
import { followRoom } from '#web/shared/ui/navigation/room-navigation';

const titlePageOf = ({ kind, showId, id }: MovieView) =>
  kind === 'episode' && showId
    ? ({ to: '/shows/$id', params: { id: showId } } as const)
    : ({ to: '/movies/$id', params: { id } } as const);

interface WatchPageProps {
  id: ItemId;
  room: Room | null;
}

/** The player of a title, alone or in `room`. Closing it opens the title's own
 * page, the show's for an episode, in its place. */
export function WatchPage({ id, room }: Readonly<WatchPageProps>) {
  const { catalogQueries } = useWebRuntime().queries;
  const { data: item } = useSuspenseQuery(catalogQueries.film(id));
  const { data: following } = useQuery(catalogQueries.following(id));
  const navigate = useNavigate();
  const router = useRouter();
  return (
    <Player
      key={playerKey(item.id, room)}
      room={room}
      item={item}
      next={following?.[0]}
      following={following}
      onPlayItem={(itemId) => navigate({ to: '/watch/$id', params: { id: itemId } })}
      onFollowRoom={(moved) => followRoom(router, moved)}
      onGoHome={() => navigate({ to: '/', replace: true })}
      onClose={() => navigate({ ...titlePageOf(item), replace: true })}
    />
  );
}
