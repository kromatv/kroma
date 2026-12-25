import { ItemId } from '@kromatv/client/media';
import { createFileRoute, redirect } from '@tanstack/react-router';
import { MoviePage } from '#web/features/catalog/detail/movie-page.component';
import { FilmAhead } from '#web/features/playback/ahead/film-ahead.component';
import { isAuthed } from '#web/shared/lib/connection/api';
import { DetailSkeleton } from '#web/shared/ui';

export const Route = createFileRoute('/_app/movies/$id')({
  loader: async ({ params, context: { runtime, queryClient } }) => {
    if (!isAuthed()) {
      throw redirect({ to: '/' });
    }
    const id = ItemId.parse(params.id);
    const { catalogQueries } = runtime.queries;
    void queryClient.query(catalogQueries.similar(id)).catch(() => undefined);
    await queryClient.query({ ...catalogQueries.item(id), staleTime: 'static' });
  },
  pendingComponent: DetailSkeleton,
  component: MovieRoute,
});

function MovieRoute() {
  return <MoviePage id={ItemId.parse(Route.useParams().id)} ahead={FilmAhead} />;
}
