import { PersonProfile } from '@kromatv/app';
import type { TmdbCredit } from '@kromatv/client/media';
import { creditsOutsideLibrary, personInvolvement, roleLabels } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box, EmptyState, PageHeader, Text } from '@kromatv/ui/kit';
import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute, redirect } from '@tanstack/react-router';
import { type CatalogEntry, CatalogGrid } from '#web/features/catalog/catalog-grid.component';
import { TmdbFilmography } from '#web/features/catalog/person/tmdb-filmography.component';
import { isAuthed, toMovieView, toShowView } from '#web/shared/lib/connection/api';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

import { PageFrame, PageSkeleton } from '#web/shared/ui';

export const Route = createFileRoute('/_app/people/$person')({
  loader: async ({ params, context: { runtime: webRuntime, queryClient } }) => {
    if (!isAuthed()) {
      throw redirect({ to: '/' });
    }
    void queryClient.prefetchQuery(webRuntime.queries.catalogQueries.personDetails(params.person));
    await queryClient.ensureQueryData(
      webRuntime.queries.catalogQueries.personCredits(params.person),
    );
  },
  pendingComponent: () => <PageSkeleton rails={0} />,
  component: PersonPage,
});

function PersonPage() {
  const webRuntime = useWebRuntime();

  const t = useT();
  const { person } = Route.useParams();
  const { data } = useSuspenseQuery(webRuntime.queries.catalogQueries.personCredits(person));
  const { data: profile } = useQuery(webRuntime.queries.catalogQueries.personDetails(person));
  const detail = profile?.person ?? null;
  const tmdbCredits = profile?.credits ?? [];
  const c = webRuntime.client;
  const { name: creditedName, results } = data;
  const entries: CatalogEntry[] = results.map((hit) =>
    hit.type === 'show'
      ? { kind: 'show', show: toShowView(c, hit.show) }
      : { kind: 'movie', movie: toMovieView(c, hit.item) },
  );
  const metas = results.map((hit) => (hit.type === 'show' ? hit.show.metadata : hit.item.metadata));
  // A segment that is only a provider id is not a name: reached from a discover
  // title's cast, nothing local carries the credit, so with no provider answer
  // there is no name to show and printing the id would be worse than saying so.
  const credited = /^\d+$/.test(creditedName) ? null : creditedName;
  const name = detail?.name ?? credited ?? t('person.unnamed');
  const involvement = personInvolvement(metas, creditedName);
  const roles = roleLabels(t, involvement);

  const body = renderPersonBody(t, entries, creditsOutsideLibrary(tmdbCredits, results));

  return (
    <PageFrame>
      <PersonProfile
        name={name}
        detail={detail}
        portrait={detail?.profileUrl ?? involvement.profileUrl}
        roles={roles}
        titleCount={entries.length}
        heading={<PageHeader.Title>{name}</PageHeader.Title>}
      />
      {body}
    </PageFrame>
  );
}

function renderLibrary(entries: CatalogEntry[], heading: string | null) {
  return (
    <section>
      {heading ? (
        <Text variant="h2" mb={20}>
          {heading}
        </Text>
      ) : null}
      <CatalogGrid entries={entries} />
    </section>
  );
}

function renderPersonBody(
  t: ReturnType<typeof useT>,
  entries: CatalogEntry[],
  elsewhere: readonly TmdbCredit[],
) {
  if (entries.length === 0 && elsewhere.length === 0) {
    return (
      <EmptyState.Root icon="user-x">
        <EmptyState.Title>{t('person.empty')}</EmptyState.Title>
      </EmptyState.Root>
    );
  }
  const heading = elsewhere.length > 0 ? t('discover.sectionLibrary') : null;
  return (
    <>
      {entries.length > 0 ? renderLibrary(entries, heading) : null}
      {elsewhere.length > 0 ? (
        <Box mt={entries.length > 0 ? 48 : 0}>
          <TmdbFilmography credits={elsewhere} />
        </Box>
      ) : null}
    </>
  );
}
