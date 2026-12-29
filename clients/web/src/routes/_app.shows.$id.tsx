import { ShowId } from '@kromatv/client/media';
import { createFileRoute, redirect } from '@tanstack/react-router';
import { heroArtAhead } from '#web/features/catalog/detail/hero/hero-art';
import { ShowPage } from '#web/features/catalog/detail/show-page.component';
import { FilmAhead } from '#web/features/playback/ahead/film-ahead.component';
import { validateShowSearch } from '#web/shared/lib/catalog/show-search';
import { isAuthed } from '#web/shared/lib/connection/api';
import { DetailSkeleton } from '#web/shared/ui';

export const Route = createFileRoute('/_app/shows/$id')({
  validateSearch: validateShowSearch,
  loader: async ({ params, context: { runtime, queryClient } }) => {
    if (!isAuthed()) {
      throw redirect({ to: '/' });
    }
    const bundle = runtime.queries.catalogQueries.showBundle(ShowId.parse(params.id));
    const { show } = (await queryClient.query({ ...bundle, staleTime: 'static' })).detail;
    const { artwork } = runtime.client.media;
    heroArtAhead({ poster: artwork.showPosterFor(show), backdrop: artwork.backdropFor(show) });
  },
  pendingComponent: DetailSkeleton,
  component: ShowRoute,
});

function ShowRoute() {
  return (
    <ShowPage
      id={ShowId.parse(Route.useParams().id)}
      season={Route.useSearch().season}
      ahead={FilmAhead}
    />
  );
}
