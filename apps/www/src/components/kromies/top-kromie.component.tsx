import { useHydrated } from '@tanstack/react-router';
import { lazy, Suspense } from 'react';
import { FallbackBoundary } from '#site/components/fallback-boundary';
import type { KromiePart } from '#site/lib/kromie-parts';
import { liveKromie } from '#site/lib/pictures';
import { drawsMotion } from '#site/lib/device';

const LiveKromie = lazy(() =>
  import('#site/components/kromies/live-kromie.component').then((mod) => ({
    default: mod.LiveKromie,
  })),
);

const SIDE = 704;

export interface TopKromieProps {
  plays: KromiePart;
}

/** The Kromie at the top of a page. It is a picture first, and stays one for a reader who asked
 *  for less motion and on a device with no graphics card: three.js and the live one are fetched once the page has hydrated. */
export function TopKromie({ plays }: Readonly<TopKromieProps>) {
  const live = useHydrated() && drawsMotion();
  const picture = (
    <img src={liveKromie(plays)} alt="" width={SIDE} height={SIDE} className="w-full" />
  );
  if (!live) {
    return picture;
  }
  return (
    <FallbackBoundary fallback={picture}>
      <Suspense fallback={picture}>
        <LiveKromie plays={plays} picture={picture} />
      </Suspense>
    </FallbackBoundary>
  );
}
