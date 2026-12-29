import { openingFrame } from '@kromatv/app';
import { useReducedMotion } from '@kromatv/ui/kit';
import { type RegisteredRouter, useRouter } from '@tanstack/react-router';
import { type RefObject, useEffect, useState } from 'react';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';
import { createGrowths, type Growth, type Growths } from './growths';

type Stage = RefObject<HTMLElement | null>;

function frameAt({ current }: Stage) {
  if (!current) {
    return null;
  }
  const { left, top, width } = current.getBoundingClientRect();
  const { height } = openingFrame({ pageWidth: width, windowHeight: innerHeight });
  return { left, top: top + scrollY, width, height };
}

function hearWindow(growths: Growths): () => void {
  const heard = new AbortController();
  const first = { capture: true, signal: heard.signal };
  document.addEventListener('click', ({ target }) => growths.press(target), first);
  addEventListener('popstate', growths.travel, first);
  return () => heard.abort();
}

interface Hearing {
  router: Pick<RegisteredRouter, 'subscribe'>;
  growths: Growths;
  onGrowth: (growth: Growth | null) => void;
}

function hearRouter({ router, growths, onGrowth }: Hearing): () => void {
  let now: Growth | null = null;
  const tell = (growth: Growth | null) => {
    now = growth;
    onGrowth(growth);
  };
  const stops = [
    router.subscribe('onBeforeNavigate', (move) =>
      move.pathChanged ? tell(growths.leave(move)) : undefined,
    ),
    router.subscribe('onRendered', () => (now ? tell(growths.land(now)) : undefined)),
  ];
  return () => stops.forEach((stop) => stop());
}

interface GrowthPlan {
  /** Stands where a page begins. */
  stage: Stage;
  /** How long the page that is left takes to be hidden, in ms. */
  coverMs: number;
}

/** The picture that is on its way between a tile and the page of its title, null at rest and for a
 *  viewer who asked for less motion. */
export function useGrowth({ stage, coverMs }: GrowthPlan): Growth | null {
  const router = useRouter();
  const { pageCover } = useWebRuntime();
  const flat = useReducedMotion();
  const [growth, setGrowth] = useState<Growth | null>(null);

  useEffect(() => {
    if (flat) {
      return undefined;
    }
    const growths = createGrowths(() => frameAt(stage));
    const onGrowth = (next: Growth | null) => {
      setGrowth(next);
      if (next && !next.landed) {
        pageCover.hold(coverMs);
      }
    };
    const stops = [hearWindow(growths), hearRouter({ router, growths, onGrowth })];
    return () => stops.forEach((stop) => stop());
  }, [router, pageCover, flat, stage, coverMs]);

  return growth;
}
