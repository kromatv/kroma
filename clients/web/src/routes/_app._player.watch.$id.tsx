import { ItemId } from '@kromatv/client/media';
import { Box, styles, useStyles } from '@kromatv/ui/kit';
import { useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router';
import { Player } from '#web/features/playback/player.component';
import { isAuthed } from '#web/shared/lib/connection/api';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

const sDefinition = styles({ black: { position: 'fixed', inset: 0, bg: 'black' } });
export const Route = createFileRoute('/_app/_player/watch/$id')({
  loader: async ({ params, context: { runtime: webRuntime, queryClient } }) => {
    if (!isAuthed()) {
      throw redirect({ to: '/' });
    }
    // The next episode (for the Netflix-style "up next" autoplay) is sequence-based
    // and public, so it loads alongside the item.
    await queryClient.ensureQueryData(
      webRuntime.queries.catalogQueries.watch(ItemId.parse(params.id)),
    );
  },
  // Player is fullscreen with its own buffering spinner; a black hold beats a
  // structural skeleton here.
  pendingComponent: PendingPlayer,
  component: WatchPage,
});

function WatchPage() {
  const webRuntime = useWebRuntime();

  const id = ItemId.parse(Route.useParams().id);
  const {
    data: { item, next, following },
  } = useSuspenseQuery(webRuntime.queries.catalogQueries.watch(id));
  const navigate = useNavigate();
  return (
    <Player
      key={item.id}
      item={item}
      next={next}
      following={following}
      onPlayNext={next ? () => navigate({ to: '/watch/$id', params: { id: next.id } }) : undefined}
      onPlayItem={(itemId) => navigate({ to: '/watch/$id', params: { id: itemId } })}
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
