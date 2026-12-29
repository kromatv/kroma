import type { Library } from '@kromatv/client/media';
import { genreLabel, genreOfSegment, pickedShelf } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { useBreakpoint } from '@kromatv/ui/kit';
import { useQuery } from '@tanstack/react-query';
import { BROWSE_COPY } from '#web/features/catalog/browse/browse-copy';
import { BROWSE_HEADING } from '#web/features/catalog/browse/browse-heading';
import { BrowseHero } from '#web/features/catalog/browse/browse-hero.component';
import {
  BrowseResults,
  type BrowseResultsProps,
  NothingToBrowse,
} from '#web/features/catalog/browse/browse-results.component';
import type { ShelvesIn } from '#web/features/catalog/browse/browse-shelves';
import type { Browsable, BrowseView, ViewOf } from '#web/features/catalog/browse/browse-views';
import { railReserve } from '#web/features/catalog/browse/rail-room';
import { useFeaturedTitle } from '#web/features/catalog/browse/use-featured-title.hook';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';
import { PageFrame } from '#web/shared/ui';

const NO_LIBRARIES: readonly Library[] = [];

interface BrowseScreenProps<T extends Browsable> extends Omit<
  BrowseResultsProps<T>,
  'shelves' | 'picked'
> {
  viewOf: ViewOf<T>;
  shelvesIn: ShelvesIn<T>;
}

/** A whole catalogue browse page: the artwork hero, the pinned filter bar,
 * the grid, and the A-Z fast-scroll rail. Films and Series render the same
 * screen over a different view model; sort, library and genre live in the
 * caller's URL search. */
export function BrowseScreen<T extends Browsable>(props: Readonly<BrowseScreenProps<T>>) {
  const { page, items, search, viewOf } = props;
  const { shelves, shelf } = useShelves(props);
  const titles = shelf?.titles ?? items;
  const view = viewOf(titles, search);
  const reserve = railReserve(useBreakpoint(), view);

  return (
    <PageFrame>
      <Heading {...props} view={view} reserve={reserve} library={shelf?.name} />
      {items.length === 0 ? (
        <NothingToBrowse page={page} says={BROWSE_COPY[page].empty} />
      ) : (
        <BrowseResults
          {...props}
          view={view}
          reserve={reserve}
          items={titles}
          shelves={shelves}
          picked={shelf?.id}
        />
      )}
    </PageFrame>
  );
}

function useShelves<T extends Browsable>(
  asked: Pick<BrowseScreenProps<T>, 'items' | 'shelvesIn' | 'search'>,
) {
  const { catalogQueries } = useWebRuntime().queries;
  const { data: libraries = NO_LIBRARIES } = useQuery(catalogQueries.libraries());
  const shelves = asked.shelvesIn(asked.items)(libraries);
  return { shelves, shelf: pickedShelf(shelves, asked.search.library) };
}

interface HeadingProps<T extends Browsable> extends Pick<
  BrowseScreenProps<T>,
  'page' | 'items' | 'search'
> {
  view: BrowseView<T>;
  reserve: number;
  library: string | undefined;
}

function Heading<T extends Browsable>(props: Readonly<HeadingProps<T>>) {
  const { page, items, search, view, reserve, library } = props;
  const t = useT();
  const featured = useFeaturedTitle(view.featured);
  const narrowedTo = search.genre ? genreLabel(t, genreOfSegment(search.genre)) : library;
  return (
    <BrowseHero
      heading={t(BROWSE_HEADING[page])}
      eyebrow={narrowedTo ?? t('browse.library')}
      countText={
        items.length > 0 ? t(BROWSE_COPY[page].count, { count: view.titles.length }) : undefined
      }
      backdrop={featured?.backdrop}
      creditTitle={featured?.title}
      reserve={reserve}
    />
  );
}
