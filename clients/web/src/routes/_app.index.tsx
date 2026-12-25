import { HeroCarousel, HeroSkeleton, sectionRows } from '@kromatv/app';
import type { ContinueItem } from '@kromatv/client/media';
import type { HomeEntry } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { EmptyState } from '@kromatv/ui/kit';
import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { type ReactNode, Suspense } from 'react';
import { ContinueRow } from '#web/features/catalog/home/continue-row.component';
import { HomeSections, SectionsSkeleton } from '#web/features/catalog/home/home-sections.component';
import { HomeAhead } from '#web/features/playback/ahead/home-ahead.component';
import { RoomsRow } from '#web/features/together/rooms-row.component';
import { isAuthed } from '#web/shared/lib/connection/api';
import { useAuth } from '#web/shared/lib/providers/auth';
import { useHomeLiveRefresh } from '#web/shared/lib/events/use-live-refresh.hook';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';
import { PageFrame } from '#web/shared/ui';

export const Route = createFileRoute('/_app/')({
  loader: ({ context: { runtime: webRuntime, queryClient } }) => {
    // The catalogue is auth-gated: skip until signed in (the gate covers the UI;
    // the root invalidates queries on login so these prefetch then).
    if (!isAuthed()) {
      return;
    }
    const { userQueries } = webRuntime.queries;
    void queryClient.prefetchQuery(userQueries.home());
    void queryClient.prefetchQuery(userQueries.continueWatching());
  },
  component: HomePage,
});

function HomePage() {
  useHomeLiveRefresh();
  return (
    <PageFrame>
      <SignedIn fallback={<HeroSkeleton />}>
        <Suspense fallback={<HeroSkeleton />}>
          <HeroSlot />
        </Suspense>
      </SignedIn>
      <RoomsRow />
      <ContinueRow />
      <SignedIn fallback={<SectionsSkeleton />}>
        <Suspense fallback={<SectionsSkeleton />}>
          <HomeSections />
        </Suspense>
        <HomeAhead />
      </SignedIn>
    </PageFrame>
  );
}

function SignedIn({ fallback, children }: Readonly<{ fallback: ReactNode; children: ReactNode }>) {
  const { user, ready } = useAuth();
  return ready && user ? children : fallback;
}

const NOTHING_STARTED: readonly ContinueItem[] = [];

function useResumable(): readonly ContinueItem[] {
  const { userQueries } = useWebRuntime().queries;
  return useQuery(userQueries.continueWatching()).data ?? NOTHING_STARTED;
}

function HeroSlot() {
  const { data: sections } = useSuspenseQuery(useWebRuntime().queries.userQueries.home());
  const resumable = useResumable();
  const hero = sections.find((section) => section.layout === 'hero' && section.items.length > 0);
  return hero ? (
    <HeroCarousel entries={sectionRows(hero)} title={hero.title} resumable={resumable} />
  ) : (
    <FeaturedHero />
  );
}

function Hero({ entry }: Readonly<{ entry: HomeEntry }>) {
  return <HeroCarousel entries={[{ entry, rank: 1, note: null }]} resumable={useResumable()} />;
}

function FeaturedHero() {
  const { catalogQueries } = useWebRuntime().queries;
  const { data: featured } = useSuspenseQuery(catalogQueries.featured());
  return featured ? <Hero entry={featured} /> : <CatalogueHero />;
}

function CatalogueHero() {
  const { catalogQueries } = useWebRuntime().queries;
  const t = useT();
  const { data: movies } = useSuspenseQuery(catalogQueries.moviesView());
  const { data: shows } = useSuspenseQuery(catalogQueries.showsView());
  const first = movies[0];
  if (first) {
    return <Hero entry={{ type: 'movie', item: first }} />;
  }
  if (shows.length > 0) {
    return null;
  }
  return (
    <EmptyState.Root icon="movie">
      <EmptyState.Title>{t('content.homeEmpty')}</EmptyState.Title>
      <EmptyState.Hint>{t('content.homeEmptyHint')}</EmptyState.Hint>
    </EmptyState.Root>
  );
}
