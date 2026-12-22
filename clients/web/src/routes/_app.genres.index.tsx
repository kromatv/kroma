import { createFileRoute } from '@tanstack/react-router';
import { GenresPending } from '#web/features/catalog/browse/genres-frame.component';
import { GenresPage } from '#web/features/catalog/browse/genres-page.component';
import { isAuthed } from '#web/shared/lib/connection/api';

export const Route = createFileRoute('/_app/genres/')({
  loader: async ({ context: { runtime, queryClient } }) => {
    if (!isAuthed()) {
      return;
    }
    const { catalogQueries } = runtime.queries;
    await Promise.all([
      queryClient.query({ ...catalogQueries.moviesView(), staleTime: 'static' }),
      queryClient.query({ ...catalogQueries.showsView(), staleTime: 'static' }),
    ]);
  },
  pendingComponent: GenresPending,
  component: GenresPage,
});
