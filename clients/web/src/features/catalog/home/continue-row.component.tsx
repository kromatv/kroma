import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

import { ContinueRail, LandscapeSkeleton } from '@kromatv/app';
import { useT } from '@kromatv/ui';
import { Box, Skeleton } from '@kromatv/ui/kit';
import { useSuspenseQuery } from '@tanstack/react-query';
import { Suspense } from 'react';
import { SectionHeading } from '#web/shared/ui/page/section-heading.component';
import { useAuth } from '#web/shared/lib/providers/auth';

export function ContinueRow() {
  const { user, ready } = useAuth();
  if (!ready || !user) {
    return null;
  }
  return (
    <Suspense fallback={<ContinueSkeleton />}>
      <ContinueSection />
    </Suspense>
  );
}

function ContinueSkeleton() {
  return (
    <Box>
      <Skeleton h={24} w={208} mt={40} mb={20} />
      <LandscapeSkeleton />
    </Box>
  );
}

function ContinueSection() {
  const webRuntime = useWebRuntime();

  const t = useT();
  const { data: items } = useSuspenseQuery(webRuntime.queries.userQueries.continueWatching());

  if (items.length === 0) {
    return null;
  }

  return (
    <section>
      <SectionHeading title={t('content.continueWatching')} />
      <ContinueRail entries={items} />
    </section>
  );
}
