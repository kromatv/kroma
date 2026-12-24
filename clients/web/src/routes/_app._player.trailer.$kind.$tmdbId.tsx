import { TmdbKind } from '@kromatv/client/discovery';
import { createFileRoute, redirect } from '@tanstack/react-router';
import { z } from 'zod';
import { BlackScreen } from '#web/features/playback/black-screen.component';
import { TrailerPage } from '#web/features/playback/clip/trailer-page.component';
import { isAuthed } from '#web/shared/lib/connection/api';

const Search = z.object({ title: z.string().optional().catch(undefined) });

export const Route = createFileRoute('/_app/_player/trailer/$kind/$tmdbId')({
  validateSearch: (raw: Record<string, unknown>) => Search.parse(raw),
  loader: async ({ params, context: { runtime, queryClient } }) => {
    const kind = TmdbKind.safeParse(params.kind);
    if (!isAuthed() || !kind.success) {
      throw redirect({ to: '/' });
    }
    const title = { kind: kind.data, tmdbId: Number(params.tmdbId) };
    await queryClient.ensureQueryData(runtime.client.query.trailers.list(title.kind, title.tmdbId));
    return title;
  },
  pendingComponent: BlackScreen,
  pendingMinMs: 0,
  component: TrailerRoute,
});

function TrailerRoute() {
  const { title } = Route.useSearch();
  return <TrailerPage {...Route.useLoaderData()} title={title} />;
}
