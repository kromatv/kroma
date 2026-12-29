import { ItemId } from '@kromatv/client/media';
import { createFileRoute, redirect } from '@tanstack/react-router';
import { heroArtAhead } from '#web/features/catalog/detail/hero/hero-art';
import { MoviePage } from '#web/features/catalog/detail/movie-page.component';
import { FilmAhead } from '#web/features/playback/ahead/film-ahead.component';
import { askWithPage } from '#web/features/playback/ahead/ask-with-page';
import { isAuthed } from '#web/shared/lib/connection/api';
import { DetailSkeleton } from '#web/shared/ui';

export const Route = createFileRoute('/_app/movies/$id')({
  loader: async ({ params, context: { runtime, queryClient } }) => {
    if (!isAuthed()) {
      throw redirect({ to: '/' });
    }
    const id = ItemId.parse(params.id);
    const { client, queries } = runtime;
    const { catalogQueries } = queries;
    askWithPage(client, id);
    void queryClient.query(catalogQueries.similar(id)).catch(() => undefined);
    const film = await queryClient.query({ ...catalogQueries.item(id), staleTime: 'static' });
    const { artwork } = client.media;
    heroArtAhead({ poster: artwork.posterFor(film), backdrop: artwork.backdropFor(film) });
  },
  pendingComponent: DetailSkeleton,
  component: MovieRoute,
});

function MovieRoute() {
  return <MoviePage id={ItemId.parse(Route.useParams().id)} ahead={FilmAhead} />;
}
