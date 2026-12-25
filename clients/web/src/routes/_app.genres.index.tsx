import { createFileRoute } from '@tanstack/react-router';
import { GenresPending } from '#web/features/catalog/browse/genres-frame.component';
import { GenresPage } from '#web/features/catalog/browse/genres-page.component';
import { loadLibrary } from '#web/features/catalog/library';

export const Route = createFileRoute('/_app/genres/')({
  loader: ({ context }) => loadLibrary(context.runtime),
  pendingComponent: GenresPending,
  component: GenresPage,
});
