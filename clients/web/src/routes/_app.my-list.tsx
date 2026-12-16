import { useT } from '@kromatv/ui';
import { Box, Button, EmptyState, If } from '@kromatv/ui/kit';
import { useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { useMemo } from 'react';
import { MoviePoster, ShowPoster } from '#web/features/catalog/cards.component';
import {
  filterSavedTitles,
  isSavedKind,
  isSavedSort,
  isSavedTab,
  SAVED_TAB_COPY,
  type SavedFilter,
  type SavedKind,
  type SavedSort,
  type SavedSource,
  type SavedTab,
  type SavedTitle,
  type SavedTitles,
  savedFacets,
  sortSavedTitles,
} from '#web/features/catalog/saved/saved-titles';
import { SavedTitlesBar } from '#web/features/catalog/saved/saved-titles-bar.component';
import { SavedTitlesHero } from '#web/features/catalog/saved/saved-titles-hero.component';
import { useSavedTitles } from '#web/features/catalog/saved/use-saved-titles.hook';
import { DiscoverCard } from '#web/features/requests/discover-card.component';
import { isAuthed } from '#web/shared/lib/connection/api';
import { useMyList } from '#web/shared/lib/providers/mylist';
import { useNotInterested } from '#web/shared/lib/providers/reactions';
import { useWatched } from '#web/shared/lib/providers/watched';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';
import { PageFrame, SkeletonRow } from '#web/shared/ui';
import { RouteLink } from '#web/shared/ui/navigation/route-link.component';
import { TileCaption } from '#web/shared/ui/posters/tile-caption.component';
import { TileGrid } from '#web/shared/ui/posters/tile-grid.component';

const NO_FILTER: SavedFilter = { kind: 'all', unavailableOnly: false };

const NO_TITLES: readonly SavedTitle[] = [];

// The tab, the sort and the filter live in the URL so a view is linkable and
// survives a reload. Each key is omitted at its default, which keeps the bare
// /my-list clean and makes "no params" mean the same thing as a first visit.
interface MyListSearch {
  tab?: SavedTab;
  sort?: SavedSort;
  kind?: SavedKind;
  unavailable?: boolean;
}

function validateSearch(s: Record<string, unknown>): MyListSearch {
  const out: MyListSearch = {};
  if (isSavedTab(s.tab) && s.tab !== 'toWatch') {
    out.tab = s.tab;
  }
  if (isSavedSort(s.sort) && s.sort !== 'recent') {
    out.sort = s.sort;
  }
  if (isSavedKind(s.kind) && s.kind !== 'all') {
    out.kind = s.kind;
  }
  if (s.unavailable === true || s.unavailable === 'true') {
    out.unavailable = true;
  }
  return out;
}

export const Route = createFileRoute('/_app/my-list')({
  validateSearch,
  loader: async ({ context: { runtime: webRuntime, queryClient } }) => {
    if (!isAuthed()) {
      return;
    }
    await Promise.all([
      queryClient.ensureQueryData(webRuntime.queries.catalogQueries.moviesView()),
      queryClient.ensureQueryData(webRuntime.queries.catalogQueries.showsView()),
    ]);
  },
  pendingComponent: MyListPending,
  component: MyListPage,
});

function MyListPending() {
  return (
    <PageFrame>
      <SavedTitlesHero tab="toWatch" titles={NO_TITLES} />
      <SkeletonRow count={10} />
    </PageFrame>
  );
}

type LibrarySource = Exclude<SavedSource, { from: 'discover' }>;

function LibraryPoster({ source, width }: Readonly<{ source: LibrarySource; width: number }>) {
  if (source.from === 'movie') {
    return <MoviePoster item={source.movie} width={width} caption={false} />;
  }
  return <ShowPoster show={source.show} width={width} caption={false} />;
}

function SavedTile({ title, width }: Readonly<{ title: SavedTitle; width: number }>) {
  const { source } = title;
  if (source.from === 'discover') {
    return <DiscoverCard entry={source.entry} width={width} />;
  }
  return (
    <>
      <LibraryPoster source={source} width={width} />
      <TileCaption title={title.title} kind={title.kind} year={title.year} rating={title.rating} />
    </>
  );
}

function SavedGrid({ titles }: Readonly<{ titles: readonly SavedTitle[] }>) {
  return (
    <TileGrid>
      {(width) => titles.map((title) => <SavedTile key={title.key} title={title} width={width} />)}
    </TileGrid>
  );
}

function NoMatches({ onClear }: Readonly<{ onClear: () => void }>) {
  const t = useT();
  return (
    <EmptyState.Root size="sm" icon="filter">
      <EmptyState.Title>{t('search.noResults')}</EmptyState.Title>
      <EmptyState.Actions>
        <Button size="sm" variant="glass" label={t('common.clear')} onPress={onClear} />
      </EmptyState.Actions>
    </EmptyState.Root>
  );
}

function TabEmpty({ tab }: Readonly<{ tab: SavedTab }>) {
  const t = useT();
  const copy = SAVED_TAB_COPY[tab];
  return (
    <EmptyState.Root icon={copy.icon}>
      <EmptyState.Title>{t(copy.emptyTitle)}</EmptyState.Title>
      <EmptyState.Hint>{t(copy.emptyHint)}</EmptyState.Hint>
      <EmptyState.Actions>
        <Button icon="search" label={t('requests.myEmptyCta')} asChild>
          <RouteLink to="/search" search={{ q: '', type: 'all' }} />
        </Button>
      </EmptyState.Actions>
    </EmptyState.Root>
  );
}

interface SavedListProps {
  list: SavedTitles;
  tab: SavedTab;
  onTab: (tab: SavedTab) => void;
}

function SavedList({ list, tab, onTab }: Readonly<SavedListProps>) {
  const { sort = 'recent', kind = 'all', unavailable = false } = Route.useSearch();
  const navigate = Route.useNavigate();
  const filter = useMemo<SavedFilter>(
    () => ({ kind, unavailableOnly: unavailable }),
    [kind, unavailable],
  );
  const setFilter = (next: SavedFilter) =>
    navigate({
      search: (p) => ({
        ...p,
        kind: next.kind === 'all' ? undefined : next.kind,
        unavailable: next.unavailableOnly ? true : undefined,
      }),
    });
  const setSort = (next: SavedSort) =>
    navigate({ search: (p) => ({ ...p, sort: next === 'recent' ? undefined : next }) });
  const facets = useMemo(() => savedFacets(list.titles), [list.titles]);
  const view = useMemo(
    () => sortSavedTitles(filterSavedTitles(list.titles, filter), sort),
    [list.titles, filter, sort],
  );

  return (
    <Box mt={28}>
      <SavedTitlesBar
        tab={tab}
        onTab={onTab}
        facets={facets}
        filter={filter}
        onFilter={setFilter}
        sort={sort}
        onSort={setSort}
      />
      <If
        condition={facets.total > 0}
        fallback={
          <If condition={list.settled}>
            <TabEmpty tab={tab} />
          </If>
        }
      >
        <If
          condition={view.length > 0}
          fallback={<NoMatches onClear={() => setFilter(NO_FILTER)} />}
        >
          <SavedGrid titles={view} />
        </If>
      </If>
    </Box>
  );
}

function isEmpty(list: SavedTitles): boolean {
  return list.settled && list.titles.length === 0;
}

function useSavedLists(): Record<SavedTab, SavedTitles> {
  const webRuntime = useWebRuntime();
  const { data: movies } = useSuspenseQuery(webRuntime.queries.catalogQueries.moviesView());
  const { data: shows } = useSuspenseQuery(webRuntime.queries.catalogQueries.showsView());
  const myList = useMyList();
  const watched = useWatched();
  const refused = useNotInterested();

  const movieById = useMemo(() => new Map(movies.map((movie) => [movie.id, movie])), [movies]);
  const showById = useMemo(() => new Map(shows.map((show) => [show.id, show])), [shows]);

  return {
    toWatch: useSavedTitles(myList.ids, myList.ready, movieById, showById),
    watched: useSavedTitles(watched.ids, watched.ready, movieById, showById),
    notInterested: useSavedTitles(refused.ids, refused.ready, movieById, showById),
  };
}

function MyListPage() {
  const { tab = 'toWatch' } = Route.useSearch();
  const navigate = Route.useNavigate();
  const setTab = (next: SavedTab) =>
    navigate({ search: (p) => ({ ...p, tab: next === 'toWatch' ? undefined : next }) });
  const lists = useSavedLists();
  const active = lists[tab];
  const nothingSaved = Object.values(lists).every(isEmpty);

  return (
    <PageFrame>
      <SavedTitlesHero tab={tab} titles={active.titles} />
      <If
        condition={nothingSaved}
        fallback={<SavedList key={tab} list={active} tab={tab} onTab={setTab} />}
      >
        <TabEmpty tab="toWatch" />
      </If>
    </PageFrame>
  );
}
