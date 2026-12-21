import { loadSession } from '@kromatv/client/accounts';
import { ItemId } from '@kromatv/client/media';
import { Box, styles, useStyles } from '@kromatv/ui/kit';
import { useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute, redirect, useNavigate, useRouter } from '@tanstack/react-router';
import { Player } from '#web/features/playback/player.component';
import { playerKey, roomToWatch, validateRoomSearch } from '#web/features/together/room-url';
import { isAuthed } from '#web/shared/lib/connection/api';
import { followRoom } from '#web/shared/ui/navigation/room-navigation';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

const sDefinition = styles({ black: { position: 'fixed', inset: 0, bg: 'black' } });
export const Route = createFileRoute('/_app/_player/watch/$id')({
  validateSearch: validateRoomSearch,
  loaderDeps: ({ search }) => ({ room: search.room }),
  loader: async ({ params, deps, context: { runtime: webRuntime, queryClient } }) => {
    if (!isAuthed()) {
      throw redirect({ to: '/' });
    }
    const id = ItemId.parse(params.id);
    const viewer = loadSession()?.user.id ?? null;
    const [room] = await Promise.all([
      roomToWatch(webRuntime.client.together, deps.room, { itemId: id, viewer }),
      // The next episode (for the Netflix-style "up next" autoplay) is sequence-based
      // and public, so it loads alongside the item.
      queryClient.ensureQueryData(webRuntime.queries.catalogQueries.watch(id)),
    ]);
    return { room };
  },
  // Player is fullscreen with its own buffering spinner; a black hold beats a
  // structural skeleton here.
  pendingComponent: PendingPlayer,
  component: WatchPage,
});

function WatchPage() {
  const webRuntime = useWebRuntime();

  const id = ItemId.parse(Route.useParams().id);
  const { room } = Route.useLoaderData();
  const {
    data: { item, next, following },
  } = useSuspenseQuery(webRuntime.queries.catalogQueries.watch(id));
  const navigate = useNavigate();
  const router = useRouter();
  return (
    <Player
      key={playerKey(item.id, room)}
      room={room}
      item={item}
      next={next}
      following={following}
      onPlayItem={(itemId) => navigate({ to: '/watch/$id', params: { id: itemId } })}
      onFollowRoom={(moved) => followRoom(router, moved)}
      onGoHome={() => navigate({ to: '/', replace: true })}
      // Back returns to the detail page of what was playing: the series page for an
      // episode, otherwise the movie page (mirrors the catalog cards' deep-link rule).
      onClose={() =>
        item.kind === 'episode' && item.showId
          ? navigate({ to: '/shows/$id', params: { id: item.showId }, replace: true })
          : navigate({ to: '/movies/$id', params: { id: item.id }, replace: true })
      }
    />
  );
}

function PendingPlayer() {
  const s = useStyles(sDefinition);
  return <Box style={s.black} />;
}
