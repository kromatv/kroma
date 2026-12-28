import {
  compareTitles,
  genreLabel,
  genreOfSegment,
  genreSegment,
  hasGenre,
  isSortMode,
  type SortMode,
} from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box, EmptyState, genreIcon, PageHeader } from '@kromatv/ui/kit';
import { createFileRoute, redirect } from '@tanstack/react-router';
import { useMemo } from 'react';
import { BrowseBar } from '#web/features/catalog/browse/browse-bar.component';
import { GenreSelect } from '#web/features/catalog/browse/genre-select.component';
import { type CatalogEntry, CatalogGrid } from '#web/features/catalog/catalog-grid.component';
import { loadLibrary, useLibrary } from '#web/features/catalog/library';
import { PageFrame, SkeletonRow } from '#web/shared/ui';
import { RouteLink } from '#web/shared/ui/navigation/route-link.component';

interface GenreSearch {
  sort?: SortMode;
}

export const Route = createFileRoute('/_app/genres/$id')({
  validateSearch: (s: Record<string, unknown>): GenreSearch =>
    isSortMode(s.sort) ? { sort: s.sort } : {},
  // An older link carries the genre's name or its slug.
  beforeLoad: ({ params, search }) => {
    const slug = genreOfSegment(params.id);
    if (!slug) {
      throw redirect({ to: '/genres', replace: true });
    }
    const canonical = genreSegment(slug);
    if (canonical !== params.id) {
      throw redirect({ to: '/genres/$id', params: { id: canonical }, search, replace: true });
    }
  },
  loader: ({ context }) => loadLibrary(context.runtime),
  pendingComponent: GenrePending,
  component: GenrePage,
});

function GenreHeader({ genre }: Readonly<{ genre: string }>) {
  const t = useT();
  return (
    <PageHeader.Root>
      <PageHeader.Back label={t('nav.genres')} asChild>
        <RouteLink to="/genres" />
      </PageHeader.Back>
      <PageHeader.Title icon={genreIcon(genre)}>{genreLabel(t, genre)}</PageHeader.Title>
    </PageHeader.Root>
  );
}

function GenrePending() {
  const genre = genreOfSegment(Route.useParams().id);
  return (
    <PageFrame>
      <GenreHeader genre={genre} />
      <Box mt={24}>
        <SkeletonRow count={14} />
      </Box>
    </PageFrame>
  );
}

const entryTitle = (entry: CatalogEntry) => (entry.kind === 'movie' ? entry.movie : entry.show);

function GenrePage() {
  const t = useT();
  const { id } = Route.useParams();
  const genre = genreOfSegment(id);
  const { sort = 'added' } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { movies, shows } = useLibrary();
  const library = [...movies, ...shows];

  const entries = useMemo<CatalogEntry[]>(() => {
    const compare = compareTitles(sort);
    return [
      ...movies.map((movie): CatalogEntry => ({ kind: 'movie', movie })),
      ...shows.map((show): CatalogEntry => ({ kind: 'show', show })),
    ]
      .filter((entry) => hasGenre(entryTitle(entry), genre))
      .sort((a, b) => compare(entryTitle(a), entryTitle(b)));
  }, [movies, shows, genre, sort]);

  return (
    <PageFrame>
      <GenreHeader genre={genre} />
      {entries.length === 0 ? (
        <EmptyState.Root icon="category">
          <EmptyState.Title>{t('search.noResults')}</EmptyState.Title>
        </EmptyState.Root>
      ) : (
        <>
          <BrowseBar
            sort={sort}
            onSort={(mode) => navigate({ search: (p) => ({ ...p, sort: mode }) })}
            filters={
              <GenreSelect
                titles={library}
                genre={id}
                onGenre={(next) => navigate({ params: { id: next }, search: (p) => p })}
              />
            }
          />
          <CatalogGrid entries={entries} />
        </>
      )}
    </PageFrame>
  );
}
