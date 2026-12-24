import { genreLabel, genreOfSegment } from '@kromatv/core';
import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { EmptyState, type IconName, useBreakpoint } from '@kromatv/ui/kit';
import { BrowseHero } from '#web/features/catalog/browse/browse-hero.component';
import {
  type Browsable,
  BrowseResults,
  type BrowseResultsProps,
} from '#web/features/catalog/browse/browse-results.component';
import { railReserve } from '#web/features/catalog/browse/rail-room';
import { useBrowseView } from '#web/features/catalog/browse/use-browse-view.hook';
import { useFeaturedTitle } from '#web/features/catalog/browse/use-featured-title.hook';
import { PageFrame } from '#web/shared/ui';

export interface BrowseScreenProps<T extends Browsable> extends BrowseResultsProps<T> {
  heading: string;
  /** Plural count line under the heading ('browse.count.movies' or '.series'). */
  countKey: MessageKey;
  emptyTitle: string;
}

/** A whole catalogue browse page: the artwork hero, the pinned filter bar,
 * the grid, and the A-Z fast-scroll rail. Films and Series render the same
 * screen over a different view model; sort/genre live in the caller's URL
 * search. */
export function BrowseScreen<T extends Browsable>({
  heading,
  countKey,
  emptyTitle,
  ...results
}: Readonly<BrowseScreenProps<T>>) {
  const t = useT();
  const { items, search, emptyIcon } = results;
  const view = useBrowseView(items, search);
  const featured = useFeaturedTitle(view.kept);
  const reserve = railReserve(useBreakpoint(), view);

  return (
    <PageFrame>
      <BrowseHero
        heading={heading}
        eyebrow={search.genre ? genreLabel(t, genreOfSegment(search.genre)) : t('browse.library')}
        countText={items.length > 0 ? t(countKey, { count: view.titles.length }) : undefined}
        backdrop={featured?.backdrop}
        creditTitle={featured?.title}
        reserve={reserve}
      />
      {items.length === 0 ? (
        <EmptyCatalog icon={emptyIcon} title={emptyTitle} />
      ) : (
        <BrowseResults view={view} reserve={reserve} {...results} />
      )}
    </PageFrame>
  );
}

function EmptyCatalog({ icon, title }: Readonly<{ icon: IconName; title: string }>) {
  return (
    <EmptyState.Root icon={icon}>
      <EmptyState.Title>{title}</EmptyState.Title>
    </EmptyState.Root>
  );
}
