import { genreLabel, genreOfSegment } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { useBreakpoint } from '@kromatv/ui/kit';
import { BROWSE_COPY } from '#web/features/catalog/browse/browse-copy';
import { BROWSE_HEADING } from '#web/features/catalog/browse/browse-heading';
import { BrowseHero } from '#web/features/catalog/browse/browse-hero.component';
import {
  type Browsable,
  BrowseResults,
  type BrowseResultsProps,
  NothingToBrowse,
} from '#web/features/catalog/browse/browse-results.component';
import { railReserve } from '#web/features/catalog/browse/rail-room';
import { useBrowseView } from '#web/features/catalog/browse/use-browse-view.hook';
import { useFeaturedTitle } from '#web/features/catalog/browse/use-featured-title.hook';
import { PageFrame } from '#web/shared/ui';

/** A whole catalogue browse page: the artwork hero, the pinned filter bar,
 * the grid, and the A-Z fast-scroll rail. Films and Series render the same
 * screen over a different view model; sort/genre live in the caller's URL
 * search. */
export function BrowseScreen<T extends Browsable>(props: Readonly<BrowseResultsProps<T>>) {
  const t = useT();
  const { page, items, search } = props;
  const copy = BROWSE_COPY[page];
  const view = useBrowseView(items, search);
  const featured = useFeaturedTitle(view.kept);
  const reserve = railReserve(useBreakpoint(), view);

  return (
    <PageFrame>
      <BrowseHero
        heading={t(BROWSE_HEADING[page])}
        eyebrow={search.genre ? genreLabel(t, genreOfSegment(search.genre)) : t('browse.library')}
        countText={items.length > 0 ? t(copy.count, { count: view.titles.length }) : undefined}
        backdrop={featured?.backdrop}
        creditTitle={featured?.title}
        reserve={reserve}
      />
      {items.length === 0 ? (
        <NothingToBrowse page={page} says={copy.empty} />
      ) : (
        <BrowseResults view={view} reserve={reserve} {...props} />
      )}
    </PageFrame>
  );
}
