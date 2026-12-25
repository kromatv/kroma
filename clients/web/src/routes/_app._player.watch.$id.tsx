import { loadSession } from '@kromatv/client/accounts';
import { ItemId } from '@kromatv/client/media';
import { createFileRoute, redirect } from '@tanstack/react-router';
import { WatchPage } from '#web/app/watch-page.component';
import { BlackScreen } from '#web/features/playback/black-screen.component';
import { askOpeningProgress } from '#web/features/playback/stream/opening-progress';
import { roomToWatch, validateRoomSearch } from '#web/features/together/room-url';
import { isAuthed } from '#web/shared/lib/connection/api';

export const Route = createFileRoute('/_app/_player/watch/$id')({
  validateSearch: validateRoomSearch,
  loaderDeps: ({ search }) => ({ room: search.room }),
  loader: async ({ params, deps, cause, context: { runtime, queryClient } }) => {
    if (!isAuthed()) {
      throw redirect({ to: '/' });
    }
    const id = ItemId.parse(params.id);
    const viewer = loadSession()?.user.id ?? null;
    if (viewer && !deps.room) {
      void askOpeningProgress(runtime.client, { itemId: id, viewer });
    }
    const { catalogQueries } = runtime.queries;
    if (cause === 'preload') {
      queryClient.setQueryData(catalogQueries.pointedAt().queryKey, id);
    }
    void queryClient.query(catalogQueries.following(id)).catch(() => undefined);
    const [room] = await Promise.all([
      roomToWatch(runtime.client.together, deps.room, { itemId: id, viewer }),
      queryClient.query({ ...catalogQueries.item(id), staleTime: 'static' }),
    ]);
    return { id, room };
  },
  pendingComponent: BlackScreen,
  pendingMinMs: 0,
  component: WatchRoute,
});

function WatchRoute() {
  return <WatchPage {...Route.useLoaderData()} />;
}
