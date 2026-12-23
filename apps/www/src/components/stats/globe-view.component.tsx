import { ClientOnly } from '@tanstack/react-router';
import { lazy, Suspense } from 'react';
import type { GlobeProps } from '#site/components/stats/globe/globe.component';
import { FallbackBoundary } from '#site/components/fallback-boundary';
import { GlobeFrame } from '#site/components/stats/globe-frame.component';

const Globe = lazy(() =>
  import('#site/components/stats/globe/globe.component').then((mod) => ({ default: mod.Globe })),
);

/**
 * The globe, on the client only and in its own chunk: three.js is fetched once
 * the page has hydrated and never runs in the prerender, which draws the frame.
 */
export function GlobeView(props: Readonly<GlobeProps>) {
  return (
    <ClientOnly fallback={<GlobeFrame />}>
      <FallbackBoundary fallback={<GlobeFrame />}>
        <Suspense fallback={<GlobeFrame />}>
          <Globe {...props} />
        </Suspense>
      </FallbackBoundary>
    </ClientOnly>
  );
}
